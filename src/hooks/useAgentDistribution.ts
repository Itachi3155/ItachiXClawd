import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';

interface ShiftTemplate {
  id: string;
  name: string;
  template_data: any;
  is_default?: boolean;
}

interface SaturdayShiftAssignment {
  shiftName: string;
  count: number;
}

interface SaturdayConfig {
  saturdayShifts: SaturdayShiftAssignment[];
  sixDayWorkers: number;
  fiveDayWorkers: number;
}

interface AgentCounts {
  weekdayShifts: Record<string, number>;
  saturdayConfig: SaturdayConfig;
}

export type { AgentCounts, SaturdayConfig, SaturdayShiftAssignment };

interface UseAgentDistributionProps {
  projectId: string;
  selectedTemplateId: string;
  templates: ShiftTemplate[];
}

export function useAgentDistribution({
  projectId,
  selectedTemplateId,
  templates,
}: UseAgentDistributionProps) {
  const [totalAgents, setTotalAgents] = useState(0);
  const [agentCounts, setAgentCounts] = useState<AgentCounts>({
    weekdayShifts: {},
    saturdayConfig: {
      saturdayShifts: [],
      sixDayWorkers: 0,
      fiveDayWorkers: 0,
    },
  });
  const [availableAgents, setAvailableAgents] = useState<Array<{
    id: string;
    name: string;
    sickDays: number;
    minusHours: number;
  }>>([]);

  const fetchAgentCount = async () => {
    try {
      const { count, error } = await supabase
        .from('project_agents')
        .select('*', { count: 'exact', head: true })
        .eq('project_id', projectId);

      if (error) throw error;
      setTotalAgents(count || 0);
    } catch (error) {
      console.error("Error fetching agent count:", error);
    }
  };

  const fetchAvailableAgents = async () => {
    try {
      const { data: projectAgentsData, error: paError } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner (
            id,
            name
          )
        `)
        .eq('project_id', projectId);

      if (paError) throw paError;

      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

      const { data: sickDaysData } = await supabase
        .from('sick_days')
        .select('agent_id')
        .gte('date', format(threeMonthsAgo, 'yyyy-MM-dd'));

      const { data: workingHoursData } = await supabase
        .from('working_hours')
        .select('agent_id, plus_minus_hours');

      const sickDaysCount: Record<string, number> = {};
      sickDaysData?.forEach(sd => {
        sickDaysCount[sd.agent_id] = (sickDaysCount[sd.agent_id] || 0) + 1;
      });

      const minusHoursMap: Record<string, number> = {};
      workingHoursData?.forEach(wh => {
        minusHoursMap[wh.agent_id] = wh.plus_minus_hours < 0 ? Math.abs(wh.plus_minus_hours) : 0;
      });
      
      const agents = (projectAgentsData || []).map((pa: any) => ({
        id: pa.users.id,
        name: pa.users.name,
        sickDays: sickDaysCount[pa.users.id] || 0,
        minusHours: minusHoursMap[pa.users.id] || 0,
      }));
      
      setAvailableAgents(agents);
    } catch (error) {
      console.error("Error fetching available agents:", error);
    }
  };

  const distributeAgentsDefault = () => {
    // ALLE Mitarbeiter auf Wochenschichten verteilen (inkl. Samstagsmitarbeiter)
    const fruehCount = Math.floor(totalAgents * 0.40);
    const spaetCount = Math.floor(totalAgents * 0.40);
    const mittelCount = totalAgents - fruehCount - spaetCount;

    // Samstag: 15% vom Gesamt-Pool
    const saturdayAgentsCount = Math.floor(totalAgents * 0.15);
    const satSixDay = Math.floor(saturdayAgentsCount * 0.4);
    const satFiveDay = saturdayAgentsCount - satSixDay;

    setAgentCounts({
      weekdayShifts: {
        'Frühschicht': fruehCount,
        'Mittelschicht': mittelCount,
        'Spätschicht': spaetCount,
      },
      saturdayConfig: {
        saturdayShifts: [
          { shiftName: 'Frühschicht Samstag', count: Math.floor(saturdayAgentsCount * 0.5) },
          { shiftName: 'Spätschicht Samstag', count: Math.ceil(saturdayAgentsCount * 0.5) },
        ],
        sixDayWorkers: satSixDay,
        fiveDayWorkers: satFiveDay,
      },
    });
  };

  const distributeAgents = () => {
    const template = templates.find(t => t.id === selectedTemplateId);
    if (!template?.template_data?.shifts) {
      distributeAgentsDefault();
      return;
    }

    const shifts = template.template_data.shifts;
    
    if (shifts.length === 0) {
      distributeAgentsDefault();
      return;
    }

    // Samstag: 15% vom Gesamt-Pool
    const saturdayAgentsCount = Math.floor(totalAgents * 0.15);

    // Filter shifts by day: weekday (Mo-Fr) and Saturday
    const weekdayShiftDefs = shifts.filter((s: any) => 
      !s.days || s.days.some((d: number) => d >= 1 && d <= 5)
    );
    
    const saturdayShiftDefs = shifts.filter((s: any) => 
      s.days && s.days.includes(6)
    );

    // Distribute ALL agents to weekday shifts (Mo-Fr)
    const weekdayShifts: Record<string, number> = {};
    if (weekdayShiftDefs.length > 0) {
      const perShift = Math.floor(totalAgents / weekdayShiftDefs.length);
      const remainder = totalAgents % weekdayShiftDefs.length;
      
      weekdayShiftDefs.forEach((shift: any, index: number) => {
        weekdayShifts[shift.name] = perShift + (index < remainder ? 1 : 0);
      });
    } else {
      weekdayShifts['Frühschicht'] = Math.floor(totalAgents * 0.40);
      weekdayShifts['Mittelschicht'] = Math.floor(totalAgents * 0.20);
      weekdayShifts['Spätschicht'] = totalAgents - weekdayShifts['Frühschicht'] - weekdayShifts['Mittelschicht'];
    }

    // Build Saturday shift assignments from template
    const saturdayShiftAssignments: SaturdayShiftAssignment[] = [];
    if (saturdayShiftDefs.length > 0) {
      const perShift = Math.floor(saturdayAgentsCount / saturdayShiftDefs.length);
      const remainder = saturdayAgentsCount % saturdayShiftDefs.length;
      
      saturdayShiftDefs.forEach((shift: any, index: number) => {
        saturdayShiftAssignments.push({
          shiftName: shift.name,
          count: perShift + (index < remainder ? 1 : 0),
        });
      });
    } else {
      saturdayShiftAssignments.push(
        { shiftName: 'Frühschicht Samstag', count: Math.floor(saturdayAgentsCount * 0.5) },
        { shiftName: 'Spätschicht Samstag', count: Math.ceil(saturdayAgentsCount * 0.5) }
      );
    }

    // Default split: 40% 6-day, 60% 5-day
    const satSixDay = Math.floor(saturdayAgentsCount * 0.4);
    const satFiveDay = saturdayAgentsCount - satSixDay;

    setAgentCounts({
      weekdayShifts,
      saturdayConfig: {
        saturdayShifts: saturdayShiftAssignments,
        sixDayWorkers: satSixDay,
        fiveDayWorkers: satFiveDay,
      },
    });
  };

  useEffect(() => {
    if (selectedTemplateId && selectedTemplateId !== 'default' && totalAgents > 0) {
      distributeAgents();
    } else if (totalAgents > 0) {
      distributeAgentsDefault();
    }
  }, [selectedTemplateId, totalAgents]);

  return {
    totalAgents,
    agentCounts,
    setAgentCounts,
    availableAgents,
    fetchAgentCount,
    fetchAvailableAgents,
  };
}
