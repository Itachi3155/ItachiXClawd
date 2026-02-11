import { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ShiftTemplate } from '@/components/shift-planning/ShiftTemplateSelector';
import { format, addDays, parseISO } from 'date-fns';
import { ExistingShift } from '@/components/shift-planning/ShiftChangeConfirmDialog';

interface AgentSchedule {
  shiftType?: string;
  shiftStart?: string;
  shiftEnd?: string;
  workDays?: number[];
}

interface Agent {
  id: string;
  name: string;
  hasConflict: boolean;
  conflictReason?: string;
  currentSchedule?: AgentSchedule;
}

interface ConflictCheckData {
  sickDays: Array<{ agent_id: string; date: string }>;
  vacations: Array<{ agent_id: string; start_date: string; end_date: string }>;
  existingSchedules: Array<{ agent_id: string; week_start: string; shift_type: string; shift_start: string; shift_end: string }>;
}

export function useQuickPlanning(projectId: string) {
  const queryClient = useQueryClient();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [totalAgents, setTotalAgents] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchAgents = useCallback(async (weekStart: string) => {
    try {
      setLoading(true);

      // Fetch project agents
      const { data: projectAgents, error: agentsError } = await supabase
        .from('project_agents')
        .select('agent_id, users!inner(id, name)')
        .eq('project_id', projectId);

      if (agentsError) throw agentsError;

      if (!projectAgents || projectAgents.length === 0) {
        setAgents([]);
        setTotalAgents(0);
        setLoading(false);
        return;
      }

      // Store total agents before filtering
      setTotalAgents(projectAgents.length);

      // Calculate week end (Sunday)
      const weekEnd = format(addDays(parseISO(weekStart), 6), 'yyyy-MM-dd');

      // Hole nur Krankheitstage IN DIESER WOCHE
      const { data: sickDays } = await supabase
        .from('sick_days')
        .select('agent_id, date')
        .gte('date', weekStart)
        .lte('date', weekEnd);

      // Hole nur Urlaube die DIESE WOCHE überschneiden
      const { data: vacations } = await supabase
        .from('vacations')
        .select('agent_id, start_date, end_date')
        .eq('status', 'approved')
        .lte('start_date', weekEnd)
        .gte('end_date', weekStart);

      const { data: existingSchedules } = await supabase
        .from('weekly_schedules')
        .select('agent_id, week_start, shift_type, shift_start, shift_end, work_days')
        .eq('week_start', weekStart);

      const conflictData: ConflictCheckData = {
        sickDays: sickDays || [],
        vacations: vacations || [],
        existingSchedules: existingSchedules || []
      };

      // Map agents with conflict info - FILTER OUT vacation, keep others with warnings
      const agentsWithConflicts: Agent[] = (projectAgents || [])
        .map((pa) => {
          const agent = (pa.users as any);
          
          const existingSchedule = conflictData.existingSchedules.find(
            s => s.agent_id === agent.id
          );
          
          const hasSick = conflictData.sickDays.some(
            s => s.agent_id === agent.id
          );
          
          const hasVacation = conflictData.vacations.some(
            v => v.agent_id === agent.id &&
                 v.start_date <= weekEnd &&
                 v.end_date >= weekStart
          );

          // IMPORTANT: Hide agents with approved vacation completely
          if (hasVacation) {
            return null;
          }

          // Only "Already scheduled" and "Sick" as warnings
          const reasons: string[] = [];
          if (existingSchedule) reasons.push('Bereits geplant');
          if (hasSick) reasons.push('Krank');

          // Build current schedule info
          const currentSchedule: AgentSchedule | undefined = existingSchedule ? {
            shiftType: existingSchedule.shift_type,
            shiftStart: existingSchedule.shift_start || undefined,
            shiftEnd: existingSchedule.shift_end || undefined,
            workDays: (existingSchedule as any).work_days || undefined
          } : undefined;

          return {
            id: agent.id,
            name: agent.name,
            hasConflict: reasons.length > 0,
            conflictReason: reasons.length > 0 ? reasons.join(', ') : undefined,
            currentSchedule
          };
        })
        .filter(agent => agent !== null) as Agent[];

      setAgents(agentsWithConflicts);
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast.error('Fehler beim Laden der Agenten');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const assignShifts = useCallback(async (
    agentIds: string[],
    weekStart: string,
    template: ShiftTemplate,
    workDays: number[]
  ) => {
    try {
      setSaving(true);

      // Konflikte werden im ShiftChangeConfirmDialog angezeigt

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!userData) throw new Error('User not found');

      const schedules = agentIds.map(agentId => ({
        agent_id: agentId,
        week_start: weekStart,
        shift_type: template.id,
        shift_start: template.start,
        shift_end: template.end,
        break_start: '12:00',
        break_end: '12:30',
        day_off: workDays.includes(0) ? 0 : 6,
        work_days: workDays,
        created_by: userData.id,
        modified_by: userData.id
      }));

      const { error } = await supabase
        .from('weekly_schedules')
        .upsert(schedules, {
          onConflict: 'agent_id,week_start'
        });

      if (error) throw error;

      toast.success(`Schichten für ${agentIds.length} Agenten zugewiesen`);
      queryClient.invalidateQueries({ queryKey: ['shift-planning', projectId] });
      await fetchAgents(weekStart);
    } catch (error) {
      console.error('Error assigning shifts:', error);
      toast.error('Fehler beim Zuweisen der Schichten');
    } finally {
      setSaving(false);
    }
  }, [agents, fetchAgents, projectId, queryClient]);

  const setFreeDays = useCallback(async (
    agentIds: string[],
    dates: Date[]
  ) => {
    try {
      setSaving(true);

      // Prüfe Konflikte für die spezifischen Tage
      const dateStrs = dates.map(d => format(d, 'yyyy-MM-dd'));

      const { data: sickOnDates } = await supabase
        .from('sick_days')
        .select('agent_id, date')
        .in('agent_id', agentIds)
        .in('date', dateStrs);

      const { data: vacationsOnDates } = await supabase
        .from('vacations')
        .select('agent_id, start_date, end_date')
        .eq('status', 'approved')
        .in('agent_id', agentIds)
        .lte('start_date', dateStrs[dateStrs.length - 1])
        .gte('end_date', dateStrs[0]);

      if ((sickOnDates?.length || 0) > 0 || (vacationsOnDates?.length || 0) > 0) {
        toast.warning('⚠️ Einige Agenten sind an diesen Tagen krank/im Urlaub - trotzdem als frei markiert');
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!userData) throw new Error('User not found');

      const overrides = agentIds.flatMap(agentId =>
        dates.map(date => ({
          agent_id: agentId,
          date: format(date, 'yyyy-MM-dd'),
          shift_type: 'Frei',
          shift_start: '00:00',
          shift_end: '00:00',
          created_by: userData.id
        }))
      );

      const { error } = await supabase
        .from('shift_overrides')
        .upsert(overrides, {
          onConflict: 'agent_id,date'
        });

      if (error) throw error;

      toast.success(`${dates.length} freie Tage für ${agentIds.length} Agenten gesetzt`);
      queryClient.invalidateQueries({ queryKey: ['shift-planning', projectId] });
    } catch (error) {
      console.error('Error setting free days:', error);
      toast.error('Fehler beim Setzen der freien Tage');
    } finally {
      setSaving(false);
    }
  }, [projectId, queryClient]);

  const overrideShift = useCallback(async (
    agentIds: string[],
    date: Date,
    template: ShiftTemplate
  ) => {
    try {
      setSaving(true);

      // Prüfe Konflikte für diesen spezifischen Tag
      const dateStr = format(date, 'yyyy-MM-dd');

      const { data: sickConflicts } = await supabase
        .from('sick_days')
        .select('agent_id')
        .in('agent_id', agentIds)
        .eq('date', dateStr);

      const { data: vacationConflicts } = await supabase
        .from('vacations')
        .select('agent_id')
        .eq('status', 'approved')
        .in('agent_id', agentIds)
        .lte('start_date', dateStr)
        .gte('end_date', dateStr);

      // Konflikte werden im ShiftChangeConfirmDialog angezeigt

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!userData) throw new Error('User not found');

      const overrides = agentIds.map(agentId => ({
        agent_id: agentId,
        date: format(date, 'yyyy-MM-dd'),
        shift_type: template.id,
        shift_start: template.start,
        shift_end: template.end,
        break_start: '12:00',
        break_end: '12:30',
        created_by: userData.id
      }));

      const { error } = await supabase
        .from('shift_overrides')
        .upsert(overrides, {
          onConflict: 'agent_id,date'
        });

      if (error) throw error;

      toast.success(`Schicht für ${agentIds.length} Agenten am ${format(date, 'dd.MM.yyyy')} überschrieben`);
      queryClient.invalidateQueries({ queryKey: ['shift-planning', projectId] });
    } catch (error) {
      console.error('Error overriding shift:', error);
      toast.error('Fehler beim Überschreiben der Schicht');
    } finally {
      setSaving(false);
    }
  }, [projectId, queryClient]);

  const checkExistingShifts = useCallback(async (
    agentIds: string[],
    weekStart: string,
    overrideDate?: Date
  ): Promise<ExistingShift[]> => {
    try {
      const existingShifts: ExistingShift[] = [];

      // Get agent names
      const { data: agentData } = await supabase
        .from('users')
        .select('id, name')
        .in('id', agentIds);

      const agentMap = new Map(agentData?.map(a => [a.id, a.name]) || []);

      if (overrideDate) {
        // Check shift_overrides for specific date
        const dateStr = format(overrideDate, 'yyyy-MM-dd');
        const { data: overrides } = await supabase
          .from('shift_overrides')
          .select('agent_id, date, shift_type, shift_start, shift_end')
          .in('agent_id', agentIds)
          .eq('date', dateStr);

        if (overrides) {
          for (const override of overrides) {
            existingShifts.push({
              agentId: override.agent_id,
              agentName: agentMap.get(override.agent_id) || 'Unbekannt',
              date: override.date,
              currentShiftType: override.shift_type,
              currentStart: override.shift_start,
              currentEnd: override.shift_end,
            });
          }
        }

        // Also check weekly_schedules for that day
        const weekStartDate = format(
          new Date(overrideDate.getFullYear(), overrideDate.getMonth(), overrideDate.getDate() - overrideDate.getDay() + 1),
          'yyyy-MM-dd'
        );

        const { data: schedules } = await supabase
          .from('weekly_schedules')
          .select('agent_id, week_start, shift_type, shift_start, shift_end, work_days')
          .in('agent_id', agentIds)
          .eq('week_start', weekStartDate);

        if (schedules) {
          const dayOfWeek = overrideDate.getDay();
          for (const schedule of schedules) {
            // Check if agent works on this day
            const workDays = schedule.work_days as number[] | null;
            if (workDays && workDays.includes(dayOfWeek)) {
              // Only add if not already in overrides
              if (!existingShifts.some(s => s.agentId === schedule.agent_id)) {
                existingShifts.push({
                  agentId: schedule.agent_id,
                  agentName: agentMap.get(schedule.agent_id) || 'Unbekannt',
                  date: dateStr,
                  currentShiftType: schedule.shift_type,
                  currentStart: schedule.shift_start || '09:00',
                  currentEnd: schedule.shift_end || '17:00',
                });
              }
            }
          }
        }
      } else {
        // Check weekly_schedules for the week
        const { data: schedules } = await supabase
          .from('weekly_schedules')
          .select('agent_id, week_start, shift_type, shift_start, shift_end')
          .in('agent_id', agentIds)
          .eq('week_start', weekStart);

        if (schedules) {
          for (const schedule of schedules) {
            existingShifts.push({
              agentId: schedule.agent_id,
              agentName: agentMap.get(schedule.agent_id) || 'Unbekannt',
              date: schedule.week_start,
              currentShiftType: schedule.shift_type,
              currentStart: schedule.shift_start || '09:00',
              currentEnd: schedule.shift_end || '17:00',
            });
          }
        }
      }

      return existingShifts;
    } catch (error) {
      console.error('Error checking existing shifts:', error);
      return [];
    }
  }, []);

  return {
    agents,
    totalAgents,
    loading,
    saving,
    fetchAgents,
    assignShifts,
    setFreeDays,
    overrideShift,
    checkExistingShifts
  };
}
