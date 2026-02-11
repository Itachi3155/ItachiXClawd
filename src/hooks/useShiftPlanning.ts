import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { format, addDays } from 'date-fns';
import { toast } from 'sonner';
import { SHIFT_TEMPLATES } from '@/components/shift-planning/ShiftTemplateSelector';

export interface ShiftAssignment {
  agent_id: string;
  agent_name: string;
  shift_type: string;
  shift_start: string;
  shift_end: string;
  planned_hours: number;
  day_off: number;
  is_sick?: boolean;
  sick_reason?: string;
}

export interface AgentWithSchedule {
  id: string;
  name: string;
  schedules: Map<string, ShiftAssignment | null>;
  hasShiftsThisWeek: boolean;
}

export interface SwapShiftParams {
  sourceAgentId: string;
  targetAgentId: string;
  sourceDate: string;
  targetDate: string;
  weekStart: string;
}

const fetchWeeklyAssignments = async (projectId: string, currentWeek: Date) => {
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(currentWeek, i));
  const weekStart = format(currentWeek, 'yyyy-MM-dd');
  const weekEnd = format(addDays(currentWeek, 6), 'yyyy-MM-dd');

  // Get project agents
  const { data: projectAgents, error: agentsError } = await supabase
    .from('project_agents')
    .select(`
      agent_id,
      users!inner (
        id,
        name
      )
    `)
    .eq('project_id', projectId);

  if (agentsError) throw agentsError;

  const agentIds = projectAgents?.map((pa: any) => pa.users.id) || [];

  // Get weekly schedules
  const { data: schedules, error: schedulesError } = await supabase
    .from('weekly_schedules')
    .select('*')
    .in('agent_id', agentIds)
    .lte('week_start', weekEnd)
    .gte('week_start', weekStart);

  if (schedulesError) throw schedulesError;

  // Get shift overrides for this week (single-day changes)
  const { data: overrides } = await supabase
    .from('shift_overrides')
    .select('*')
    .in('agent_id', agentIds)
    .gte('date', weekStart)
    .lte('date', weekEnd);

  // Get sick days for this week
  const { data: sickDays } = await supabase
    .from('sick_days')
    .select('*')
    .in('agent_id', agentIds)
    .gte('date', weekStart)
    .lte('date', weekEnd);

  const sickDaysMap = new Map<string, any>();
  sickDays?.forEach((sd: any) => {
    sickDaysMap.set(`${sd.agent_id}-${sd.date}`, sd);
  });

  const overridesMap = new Map<string, any>();
  overrides?.forEach((ov: any) => {
    overridesMap.set(`${ov.agent_id}-${ov.date}`, ov);
  });

  // Build assignment map
  const assignmentMap = new Map<string, ShiftAssignment[]>();
  const agentsWithSchedules: AgentWithSchedule[] = [];

  projectAgents?.forEach((pa: any) => {
    const agentSchedules = new Map<string, ShiftAssignment | null>();
    let hasShifts = false;

    weekDays.forEach((day) => {
      const dayStr = format(day, 'yyyy-MM-dd');
      const dayOfWeek = day.getDay() === 0 ? 7 : day.getDay(); // Convert Sunday from 0 to 7

      const schedule = schedules?.find(
        (s: any) => s.agent_id === pa.users.id && s.week_start <= dayStr
      );

      // Check for single-day override (especially for Saturday shifts)
      const override = overridesMap.get(`${pa.users.id}-${dayStr}`);
      const sickDay = sickDaysMap.get(`${pa.users.id}-${dayStr}`);

      if (!assignmentMap.has(dayStr)) {
        assignmentMap.set(dayStr, []);
      }

      // PRIORITY 1: Override has absolute precedence
      if (override) {
        // If override is "frei", show as free day
        if (override.shift_type === 'frei') {
          agentSchedules.set(dayStr, null);
        } else {
          // Show override shift (even if day_off matches this day)
          const template = SHIFT_TEMPLATES.find(t => t.id === override.shift_type);
          
          const assignment: ShiftAssignment = {
            agent_id: pa.users.id,
            agent_name: pa.users.name,
            shift_type: override.shift_type,
            shift_start: override.shift_start || template?.start || '08:00',
            shift_end: override.shift_end || template?.end || '16:00',
            planned_hours: template?.hours || 8,
            day_off: schedule?.day_off || 0,
            is_sick: !!sickDay,
            sick_reason: sickDay?.reason
          };
          
          agentSchedules.set(dayStr, assignment);
          assignmentMap.get(dayStr)?.push(assignment);
          hasShifts = true;
        }
      }
      // PRIORITY 2: Weekly schedule (only if no override exists)
      else if (schedule && schedule.work_days?.includes(dayOfWeek) && schedule.day_off !== dayOfWeek) {
        const template = SHIFT_TEMPLATES.find(t => t.id === schedule.shift_type);
        
        const assignment: ShiftAssignment = {
          agent_id: pa.users.id,
          agent_name: pa.users.name,
          shift_type: schedule.shift_type,
          shift_start: schedule.shift_start || template?.start || '08:00',
          shift_end: schedule.shift_end || template?.end || '16:00',
          planned_hours: template?.hours || 8,
          day_off: schedule.day_off,
          is_sick: !!sickDay,
          sick_reason: sickDay?.reason
        };
        
        agentSchedules.set(dayStr, assignment);
        assignmentMap.get(dayStr)?.push(assignment);
        hasShifts = true;
      }
      // PRIORITY 3: No override, no schedule → Free day
      else {
        agentSchedules.set(dayStr, null);
      }
    });

    agentsWithSchedules.push({
      id: pa.users.id,
      name: pa.users.name,
      schedules: agentSchedules,
      hasShiftsThisWeek: hasShifts,
    });
  });

  // Sort agents alphabetically by name
  agentsWithSchedules.sort((a, b) => a.name.localeCompare(b.name, 'de'));

  return { assignmentMap, agentsWithSchedules, weekDays };
};

export function useShiftPlanning(projectId: string, currentWeek: Date) {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['shift-planning', projectId, format(currentWeek, 'yyyy-MM-dd')],
    queryFn: () => fetchWeeklyAssignments(projectId, currentWeek),
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 30, // 30 minutes (formerly cacheTime)
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ 
      queryKey: ['shift-planning', projectId] 
    });
  };

  const updateTemplateMutation = useMutation({
    mutationFn: async ({ templateId, start, end }: { templateId: string; start: string; end: string }) => {
      const { data: schedulesToUpdate } = await supabase
        .from('weekly_schedules')
        .select('id')
        .eq('shift_type', templateId);

      if (schedulesToUpdate && schedulesToUpdate.length > 0) {
        const { error } = await supabase
          .from('weekly_schedules')
          .update({
            shift_start: start,
            shift_end: end
          })
          .eq('shift_type', templateId);

        if (error) throw error;
        return schedulesToUpdate.length;
      }
      return 0;
    },
    onSuccess: (count) => {
      if (count > 0) {
        toast.success(`✅ ${count} Schichten aktualisiert`);
      } else {
        toast.success('✅ Schichtvorlage aktualisiert');
      }
      invalidate();
    },
    onError: () => {
      toast.error('❌ Fehler beim Aktualisieren der Schichten');
    },
  });

  const swapShiftMutation = useMutation({
    mutationFn: async ({
      sourceAgentId,
      targetAgentId,
      sourceDate,
      targetDate,
      weekStart
    }: SwapShiftParams) => {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!currentUser) throw new Error('User not found');

      // 1. Get source agent's shift for the specific date
      const { data: sourceSchedule } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('agent_id', sourceAgentId)
        .eq('week_start', weekStart)
        .maybeSingle();

      const { data: sourceOverride } = await supabase
        .from('shift_overrides')
        .select('*')
        .eq('agent_id', sourceAgentId)
        .eq('date', sourceDate)
        .maybeSingle();

      // 2. Get target agent's shift for the specific date
      const { data: targetSchedule } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('agent_id', targetAgentId)
        .eq('week_start', weekStart)
        .maybeSingle();

      const { data: targetOverride } = await supabase
        .from('shift_overrides')
        .select('*')
        .eq('agent_id', targetAgentId)
        .eq('date', targetDate)
        .maybeSingle();

      // Determine source day of week and check if it's a free day
      const sourceDayOfWeek = new Date(sourceDate).getDay() === 0 ? 7 : new Date(sourceDate).getDay();
      // A day is free if: no override exists AND (not in work_days OR is day_off)
      const sourceIsFreeDay = !sourceOverride && (!sourceSchedule?.work_days?.includes(sourceDayOfWeek) || sourceSchedule?.day_off === sourceDayOfWeek);
      
      // Determine target day of week and check if it's a free day
      const targetDayOfWeek = new Date(targetDate).getDay() === 0 ? 7 : new Date(targetDate).getDay();
      const targetIsFreeDay = !targetOverride && (!targetSchedule?.work_days?.includes(targetDayOfWeek) || targetSchedule?.day_off === targetDayOfWeek);

      // Use override if exists, otherwise use schedule
      const sourceShift = sourceOverride || sourceSchedule;
      const targetShift = targetOverride || targetSchedule;

      // Handle different swap scenarios
      
      // Scenario 1: Both have shifts (normal swap)
      if (sourceShift && !sourceIsFreeDay && targetShift && !targetIsFreeDay) {
        // Swap both shifts via overrides
        await supabase
          .from('shift_overrides')
          .upsert({
            agent_id: sourceAgentId,
            date: sourceDate,
            shift_type: targetShift.shift_type,
            shift_start: targetShift.shift_start,
            shift_end: targetShift.shift_end,
            break_start: targetShift.break_start,
            break_end: targetShift.break_end,
            created_by: currentUser.id
          }, {
            onConflict: 'agent_id,date'
          });

        await supabase
          .from('shift_overrides')
          .upsert({
            agent_id: targetAgentId,
            date: targetDate,
            shift_type: sourceShift.shift_type,
            shift_start: sourceShift.shift_start,
            shift_end: sourceShift.shift_end,
            break_start: sourceShift.break_start,
            break_end: sourceShift.break_end,
            created_by: currentUser.id
          }, {
            onConflict: 'agent_id,date'
          });
      }
      // Scenario 2: Source has shift, target is free day
      else if (sourceShift && !sourceIsFreeDay && targetIsFreeDay) {
        // Source becomes free
        await supabase
          .from('shift_overrides')
          .upsert({
            agent_id: sourceAgentId,
            date: sourceDate,
            shift_type: 'frei',
            shift_start: '00:00',
            shift_end: '00:00',
            created_by: currentUser.id
          }, {
            onConflict: 'agent_id,date'
          });

        // Target gets source's shift
        await supabase
          .from('shift_overrides')
          .upsert({
            agent_id: targetAgentId,
            date: targetDate,
            shift_type: sourceShift.shift_type,
            shift_start: sourceShift.shift_start,
            shift_end: sourceShift.shift_end,
            break_start: sourceShift.break_start,
            break_end: sourceShift.break_end,
            created_by: currentUser.id
          }, {
            onConflict: 'agent_id,date'
          });
      }
      // Scenario 3: Source is free day, target has shift
      else if (sourceIsFreeDay && targetShift && !targetIsFreeDay) {
        // Source gets target's shift
        await supabase
          .from('shift_overrides')
          .upsert({
            agent_id: sourceAgentId,
            date: sourceDate,
            shift_type: targetShift.shift_type,
            shift_start: targetShift.shift_start,
            shift_end: targetShift.shift_end,
            break_start: targetShift.break_start,
            break_end: targetShift.break_end,
            created_by: currentUser.id
          }, {
            onConflict: 'agent_id,date'
          });

        // Target becomes free
        await supabase
          .from('shift_overrides')
          .upsert({
            agent_id: targetAgentId,
            date: targetDate,
            shift_type: 'frei',
            shift_start: '00:00',
            shift_end: '00:00',
            created_by: currentUser.id
          }, {
            onConflict: 'agent_id,date'
          });
      }
      // Scenario 4: Both are free days (swap free days)
      else if (sourceIsFreeDay && targetIsFreeDay) {
        // Nothing to do - both stay free
        return { success: true };
      }
      // Scenario 5: No valid swap scenario
      else {
        throw new Error('Ungültiger Tausch: Keine Schichten gefunden');
      }
      
      return { success: true };
    },
    onSuccess: () => {
      toast.success('✅ Schichten für diesen Tag erfolgreich getauscht');
      invalidate();
    },
    onError: (error: Error) => {
      toast.error(`❌ Fehler: ${error.message}`);
    },
  });

  const swapWeekMutation = useMutation({
    mutationFn: async ({
      sourceAgentId,
      targetAgentId,
      weekStart
    }: { sourceAgentId: string; targetAgentId: string; weekStart: string }) => {
      // 1. Hole Source Schedule
      const { data: sourceSchedule, error: sourceError } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('agent_id', sourceAgentId)
        .eq('week_start', weekStart)
        .maybeSingle();
        
      if (sourceError) throw sourceError;
      
      // 2. Hole Target Schedule (falls vorhanden)
      const { data: targetSchedule, error: targetError } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('agent_id', targetAgentId)
        .eq('week_start', weekStart)
        .maybeSingle();
      
      if (targetError) throw targetError;
      
      if (!sourceSchedule) {
        throw new Error('Quell-Schicht nicht gefunden');
      }
      
      // 3. Tausche die kompletten Wochenpläne
      if (targetSchedule) {
        // Beide Agenten haben Schedules - tausche sie komplett
        const sourceData = {
          shift_type: sourceSchedule.shift_type,
          shift_start: sourceSchedule.shift_start,
          shift_end: sourceSchedule.shift_end,
          break_start: sourceSchedule.break_start,
          break_end: sourceSchedule.break_end,
          work_days: sourceSchedule.work_days,
          day_off: sourceSchedule.day_off,
        };
        
        const targetData = {
          shift_type: targetSchedule.shift_type,
          shift_start: targetSchedule.shift_start,
          shift_end: targetSchedule.shift_end,
          break_start: targetSchedule.break_start,
          break_end: targetSchedule.break_end,
          work_days: targetSchedule.work_days,
          day_off: targetSchedule.day_off,
        };
        
        // Update Source Agent mit Target's Daten
        const { error: updateSourceError } = await supabase
          .from('weekly_schedules')
          .update({ 
            ...targetData,
            modified_at: new Date().toISOString()
          })
          .eq('id', sourceSchedule.id);
        
        if (updateSourceError) throw updateSourceError;
        
        // Update Target Agent mit Source's Daten
        const { error: updateTargetError } = await supabase
          .from('weekly_schedules')
          .update({ 
            ...sourceData,
            modified_at: new Date().toISOString()
          })
          .eq('id', targetSchedule.id);
        
        if (updateTargetError) throw updateTargetError;
      } else {
        // Target Agent hat keine Schedule - übertrage Source's Schedule zum Target
        // und lösche Source's Schedule
        const { error: insertError } = await supabase
          .from('weekly_schedules')
          .insert({
            agent_id: targetAgentId,
            week_start: weekStart,
            shift_type: sourceSchedule.shift_type,
            shift_start: sourceSchedule.shift_start,
            shift_end: sourceSchedule.shift_end,
            break_start: sourceSchedule.break_start,
            break_end: sourceSchedule.break_end,
            work_days: sourceSchedule.work_days,
            day_off: sourceSchedule.day_off,
            created_by: sourceSchedule.created_by
          });
        
        if (insertError) throw insertError;
        
        // Lösche Source's Schedule
        const { error: deleteError } = await supabase
          .from('weekly_schedules')
          .delete()
          .eq('id', sourceSchedule.id);
        
        if (deleteError) throw deleteError;
      }
      
      return { success: true };
    },
    onSuccess: () => {
      toast.success('✅ Wochenpläne erfolgreich getauscht');
      invalidate();
    },
    onError: (error: Error) => {
      toast.error(`❌ Fehler: ${error.message}`);
    },
  });

  return {
    assignments: data?.assignmentMap || new Map(),
    agents: data?.agentsWithSchedules || [],
    weekDays: data?.weekDays || [],
    isLoading,
    error,
    invalidate,
    updateTemplate: updateTemplateMutation.mutate,
    swapShift: swapShiftMutation.mutate,
    swapWeek: swapWeekMutation.mutate,
    isSwapping: swapShiftMutation.isPending || swapWeekMutation.isPending,
  };
}
