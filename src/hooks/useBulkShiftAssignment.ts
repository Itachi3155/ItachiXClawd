import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  getWeekStart,
  hasConflictOnDate,
  createScheduleBatch,
  type ConflictCheckData,
} from '@/lib/utils/shiftAssignmentUtils';

export interface Agent {
  id: string;
  name: string;
  hasConflict: boolean;
  conflictReason?: string;
}

export interface ShiftTemplate {
  id: string;
  name: string;
  start: string;
  end: string;
}

export function useBulkShiftAssignment(projectId: string, dates: Date[]) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchAgents = useCallback(async () => {
    if (!projectId || dates.length === 0) return;

    setLoading(true);
    try {
      console.log('[BulkShift] Fetching agents for project:', projectId, 'dates:', dates.length);
      
      // Fetch project agents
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

      console.log('[BulkShift] Found agents:', projectAgents?.length);
      if (agentsError) throw agentsError;

      const agentIds = projectAgents?.map((pa: any) => pa.users.id) || [];
      if (agentIds.length === 0) {
        console.log('[BulkShift] No agents found for project');
        setAgents([]);
        return;
      }

      // Fetch conflict data in parallel
      const dateStrings = dates.map(d => format(d, 'yyyy-MM-dd'));
      const minDate = dateStrings[0];
      const maxDate = dateStrings[dateStrings.length - 1];

      const [schedulesRes, sickDaysRes, vacationsRes] = await Promise.all([
        supabase
          .from('weekly_schedules')
          .select('agent_id, week_start, day_off')
          .in('agent_id', agentIds),
        supabase
          .from('sick_days')
          .select('agent_id, date')
          .in('agent_id', agentIds)
          .gte('date', minDate)
          .lte('date', maxDate),
        supabase
          .from('vacations')
          .select('agent_id, start_date, end_date, status')
          .in('agent_id', agentIds)
          .or(`start_date.lte.${maxDate},end_date.gte.${minDate}`)
          .in('status', ['approved', 'requested']),
      ]);

      // Build conflict data maps per agent
      const conflictDataByAgent = new Map<string, ConflictCheckData>();
      
      agentIds.forEach((agentId: string) => {
        const sickDays = new Set(
          sickDaysRes.data
            ?.filter((sd: any) => sd.agent_id === agentId)
            .map((sd: any) => sd.date) || []
        );

        const vacations =
          vacationsRes.data
            ?.filter((v: any) => v.agent_id === agentId)
            .map((v: any) => ({
              start: v.start_date,
              end: v.end_date,
            })) || [];

        const existingSchedules =
          schedulesRes.data?.filter((s: any) => s.agent_id === agentId) || [];

        conflictDataByAgent.set(agentId, {
          sickDays,
          vacations,
          existingSchedules,
        });
      });

      // Check conflicts for each agent across all selected dates
      const agentList: Agent[] = projectAgents.map((pa: any) => {
        const agentId = pa.users.id;
        const conflictData = conflictDataByAgent.get(agentId)!;

        let hasConflict = false;
        let conflictReason: string | undefined;

        for (const date of dates) {
          const conflict = hasConflictOnDate(agentId, date, conflictData);
          if (conflict.hasConflict) {
            hasConflict = true;
            conflictReason = conflict.reason;
            break;
          }
        }

        return {
          id: agentId,
          name: pa.users.name,
          hasConflict,
          conflictReason,
        };
      });

      console.log('[BulkShift] Agent list created:', agentList.length, 'agents');
      console.log('[BulkShift] Available agents:', agentList.filter(a => !a.hasConflict).length);
      console.log('[BulkShift] Agents with conflicts:', agentList.filter(a => a.hasConflict).length);

      setAgents(agentList.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast.error('Fehler beim Laden der Agenten');
    } finally {
      setLoading(false);
    }
  }, [projectId, dates]);

  const saveAssignments = useCallback(
    async (selectedAgentIds: string[], shiftTemplate: ShiftTemplate) => {
      if (selectedAgentIds.length === 0) {
        toast.error('Bitte wähle mindestens einen Agenten aus');
        return false;
      }

      setSaving(true);
      try {
        const { data: userData } = await supabase.auth.getUser();
        const currentUserId = userData.user?.id;

        if (!currentUserId) {
          throw new Error('User not authenticated');
        }

        // Group dates by week_start for batch processing
        const weekGroups = new Map<string, Date[]>();
        dates.forEach(date => {
          const weekStart = getWeekStart(date);
          if (!weekGroups.has(weekStart)) {
            weekGroups.set(weekStart, []);
          }
          weekGroups.get(weekStart)!.push(date);
        });

        // Create batch inserts for each week
        const allSchedules = [];
        for (const [weekStart, _weekDates] of weekGroups) {
          const batch = createScheduleBatch(
            selectedAgentIds,
            weekStart,
            {
              type: shiftTemplate.id,
              start: shiftTemplate.start,
              end: shiftTemplate.end,
            },
            currentUserId
          );
          allSchedules.push(...batch);
        }

        // Perform batch upsert
        const { error } = await supabase.from('weekly_schedules').upsert(
          allSchedules,
          {
            onConflict: 'agent_id,week_start',
            ignoreDuplicates: false,
          }
        );

        if (error) throw error;

        toast.success(
          `${selectedAgentIds.length} Agent(en) erfolgreich für ${dates.length} Tag(e) zugewiesen`
        );
        return true;
      } catch (error) {
        console.error('Error saving assignments:', error);
        toast.error('Fehler beim Speichern der Zuweisungen');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [dates]
  );

  return {
    agents,
    loading,
    saving,
    fetchAgents,
    saveAssignments,
  };
}
