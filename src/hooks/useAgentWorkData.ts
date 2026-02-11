import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { WorkSessionData, AgentWorkStats, AgentWorkDataResult, DateRange, MonthlyContractData } from '@/components/agent-work/types';
import { toast } from 'sonner';
import { isPastDate } from '@/lib/utils/dateUtils';

interface PlannedDay {
  date: string;
  shift_type: string;
  planned_hours: number;
}

interface WeeklySchedule {
  week_start: string;
  shift_type: string;
  day_off: number;
  work_days: number[] | null;
  shift_start: string | null;
  shift_end: string | null;
  break_start: string | null;
  break_end: string | null;
  planned_large_break_duration: number | null;
}

// Berechne geplante Stunden basierend auf Schichttyp (Fallback)
function calculatePlannedHoursFromShiftType(shiftType: string): number {
  const lowerType = shiftType.toLowerCase();
  
  if (lowerType.includes('früh') || lowerType.includes('mittel') || lowerType.includes('spät') || lowerType.includes('nacht')) {
    return 8.0;
  }
  if (lowerType.includes('6h') || lowerType.includes('teilzeit_6h')) {
    return 6.0;
  }
  if (lowerType.includes('4h') || lowerType.includes('teilzeit_4h')) {
    return 4.0;
  }
  if (lowerType === 'teilzeit') {
    return 6.0;
  }
  if (lowerType === 'frei' || lowerType === 'urlaub' || lowerType === 'krank') {
    return 0;
  }
  
  return 8.0; // Default
}

// Berechne geplante Stunden aus tatsächlichen Schichtzeiten
function calculatePlannedHoursFromTimes(
  shiftStart: string | null, 
  shiftEnd: string | null,
  shiftType: string,
  breakDuration: number = 30
): number {
  // Fallback: Wenn keine Zeiten vorhanden, nutze alte Logik
  if (!shiftStart || !shiftEnd) {
    return calculatePlannedHoursFromShiftType(shiftType);
  }

  try {
    const [startHours, startMinutes] = shiftStart.split(':').map(Number);
    const [endHours, endMinutes] = shiftEnd.split(':').map(Number);

    const startTotalMinutes = startHours * 60 + startMinutes;
    const endTotalMinutes = endHours * 60 + endMinutes;

    // Netto-Minuten: Brutto minus grosse Pause (default 30 Min.)
    const netMinutes = Math.max(0, endTotalMinutes - startTotalMinutes - breakDuration);
    const netHours = netMinutes / 60;

    if (netHours < 0.5 || netHours > 12) {
      console.warn(`Implausible net shift hours: ${netHours}h (${shiftStart} - ${shiftEnd}, break: ${breakDuration}min)`);
      return calculatePlannedHoursFromShiftType(shiftType);
    }

    return Number(netHours.toFixed(2));
  } catch (error) {
    console.error('Error calculating planned hours from times:', error);
    return calculatePlannedHoursFromShiftType(shiftType);
  }
}

// Generiere alle geplanten Arbeitstage basierend auf weekly_schedules
function generatePlannedDays(
  schedules: WeeklySchedule[], 
  startDate: string, 
  endDate: string
): PlannedDay[] {
  const planned: PlannedDay[] = [];
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dateStr = d.toISOString().split('T')[0];
    const dayOfWeek = d.getDay(); // 0=Sonntag, 1=Montag,...
    
    // Finde passenden Schedule
    const schedule = schedules.find(s => {
      const weekStart = new Date(s.week_start);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      return d >= weekStart && d <= weekEnd;
    });
    
    if (!schedule) continue;
    
    // Prüfe ob Arbeitstag
    const isDayOff = schedule.day_off === dayOfWeek;
    const isWorkDay = schedule.work_days?.includes(dayOfWeek) ?? true;
    
    if (!isDayOff && isWorkDay && schedule.shift_type.toLowerCase() !== 'frei') {
      planned.push({
        date: dateStr,
        shift_type: schedule.shift_type,
        planned_hours: calculatePlannedHoursFromTimes(
          schedule.shift_start,
          schedule.shift_end,
          schedule.shift_type,
          schedule.planned_large_break_duration ?? 30
        )
      });
    }
  }
  
  return planned;
}

export const useAgentWorkData = (
  agentId: string | null,
  projectId: string | null,
  dateRange: DateRange
): AgentWorkDataResult => {
  const [workSessions, setWorkSessions] = useState<WorkSessionData[]>([]);
  const [stats, setStats] = useState<AgentWorkStats>({
    total_planned: 0,
    total_actual: 0,
    total_delta: 0,
    sick_days_count: 0,
    vacation_days_count: 0,
    overtime_days: [],
    undertime_days: [],
    avg_planned_per_day: 0,
    avg_actual_per_day: 0,
    fulfillment_rate: 0,
  });
  const [monthlyContractData, setMonthlyContractData] = useState<MonthlyContractData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    if (!agentId || !projectId) return;

    setLoading(true);
    setError(null);

    try {
      const startDate = dateRange.start.toISOString().split('T')[0];
      const endDate = dateRange.end.toISOString().split('T')[0];

      // Fetch work sessions (contains planned_hours from trigger)
      const { data: workSessions, error: workError } = await supabase
        .from('work_sessions')
        .select('*')
        .eq('agent_id', agentId)
        .eq('project_id', projectId)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: true });

      if (workError) throw workError;

      // Fetch weekly schedules for shift_type information
      const weekStartDate = new Date(dateRange.start);
      weekStartDate.setDate(weekStartDate.getDate() - 14); // 2 Wochen zurück
      const { data: schedules, error: schedulesError } = await supabase
        .from('weekly_schedules')
        .select('week_start, shift_type, day_off, work_days, shift_start, shift_end, break_start, break_end, planned_large_break_duration')
        .eq('agent_id', agentId)
        .gte('week_start', weekStartDate.toISOString().split('T')[0])
        .lte('week_start', endDate);

      if (schedulesError) throw schedulesError;

      // Fetch sick days
      const { data: sickDays, error: sickError } = await supabase
        .from('sick_days')
        .select('*')
        .eq('agent_id', agentId)
        .gte('date', startDate)
        .lte('date', endDate);

      if (sickError) throw sickError;

      // Fetch vacations
      const { data: vacations, error: vacationsError } = await supabase
        .from('vacations')
        .select('*')
        .eq('agent_id', agentId)
        .or(`and(start_date.lte.${endDate},end_date.gte.${startDate})`);

      if (vacationsError) throw vacationsError;

      // Generiere alle geplanten Tage basierend auf weekly_schedules
      const plannedDays = generatePlannedDays(schedules as WeeklySchedule[] || [], startDate, endDate);

      // Erstelle Maps für schnellen Zugriff
      const workSessionsMap = new Map(
        (workSessions || []).map(ws => [ws.date, ws])
      );

      const sickDaysSet = new Set(
        (sickDays || []).map(sd => sd.date)
      );

      // Erstelle Set von Urlaubstagen (nur genehmigte)
      const vacationDaysSet = new Set<string>();
      (vacations || []).forEach(v => {
        if (v.status === 'approved') {
          const start = new Date(v.start_date);
          const end = new Date(v.end_date);
          for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            vacationDaysSet.add(d.toISOString().split('T')[0]);
          }
        }
      });

      // Erstelle Set ALLER relevanten Tage (geplant + gestempelt)
      const allDatesSet = new Set<string>(plannedDays.map(p => p.date));
      (workSessions || []).forEach(ws => {
        allDatesSet.add(ws.date);
      });
      const allDates = Array.from(allDatesSet).sort();

      // Verarbeite ALLE Tage (geplant + ungeplant)
      const processedSessions: WorkSessionData[] = allDates.map(date => {
        const planned = plannedDays.find(p => p.date === date);
        const workSession = workSessionsMap.get(date);
        const isSick = sickDaysSet.has(date);
        const isVacation = vacationDaysSet.has(date);

        // Bestimme geplante Stunden und Schichttyp
        let plannedHours = 0;
        let shiftType = 'nicht_geplant';
        
        if (planned) {
          plannedHours = planned.planned_hours;
          shiftType = planned.shift_type;
        } else if (workSession?.planned_hours) {
          plannedHours = workSession.planned_hours;
          shiftType = 'ungeplant_gearbeitet';
        }

        if (workSession) {
          // Echter Arbeitstag mit Stempelzeiten
          return {
            id: workSession.id,
            date: workSession.date,
            start_time: workSession.start_time,
            end_time: workSession.end_time,
            planned_hours: workSession.planned_hours || plannedHours,
            net_hours: workSession.net_hours || 0,
            gross_hours: workSession.gross_hours || 0,
            delta_hours: workSession.delta_hours || 0,
            pause_small_total_minutes: workSession.pause_small_total_minutes || 0,
            pause_large_total_minutes: workSession.pause_large_total_minutes || 0,
            status: workSession.status,
            shift_type: shiftType,
            is_sick: isSick,
            is_vacation: isVacation,
          };
        } else if (isSick || isVacation) {
          // Kranktag oder Urlaub - neutral
          return {
            id: `absence-${date}`,
            date: date,
            start_time: null,
            end_time: null,
            planned_hours: plannedHours,
            net_hours: 0,
            gross_hours: 0,
            delta_hours: 0,
            pause_small_total_minutes: 0,
            pause_large_total_minutes: 0,
            status: isSick ? 'sick' : 'vacation',
            shift_type: shiftType,
            is_sick: isSick,
            is_vacation: isVacation,
          };
        } else if (planned) {
          // Geplant aber nicht gearbeitet
          // Nur Minusstunden für vergangene Tage!
          const dateIsPast = isPastDate(date);
          
          return {
            id: `missing-${date}`,
            date: date,
            start_time: null,
            end_time: null,
            planned_hours: plannedHours,
            net_hours: 0,
            gross_hours: 0,
            delta_hours: dateIsPast ? -plannedHours : 0,
            pause_small_total_minutes: 0,
            pause_large_total_minutes: 0,
            status: dateIsPast ? 'absent' : 'planned',
            shift_type: shiftType,
            is_sick: false,
            is_vacation: false,
          };
        } else {
          // Ungeplant und nicht gearbeitet (sollte nicht vorkommen)
          return {
            id: `unknown-${date}`,
            date: date,
            start_time: null,
            end_time: null,
            planned_hours: 0,
            net_hours: 0,
            gross_hours: 0,
            delta_hours: 0,
            pause_small_total_minutes: 0,
            pause_large_total_minutes: 0,
            status: 'logged_out',
            shift_type: 'nicht_geplant',
            is_sick: false,
            is_vacation: false,
          };
        }
      });

      // Calculate statistics
      const sickDaysCount = sickDays?.length || 0;
      const vacationDaysCount = vacations?.reduce((count, v) => {
        const start = new Date(v.start_date);
        const end = new Date(v.end_date);
        const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        return count + days;
      }, 0) || 0;
      
      const calculatedStats = calculateStats(processedSessions, sickDaysCount, vacationDaysCount);

      setWorkSessions(processedSessions);
      setStats(calculatedStats);

      // Fetch monthly contract status
      await fetchMonthlyContractStatus();
    } catch (err) {
      console.error('Error fetching agent work data:', err);
      setError(err as Error);
      toast.error('Fehler beim Laden der Arbeitsdaten');
    } finally {
      setLoading(false);
    }
  }, [agentId, projectId, dateRange]);

  const fetchMonthlyContractStatus = useCallback(async () => {
    if (!agentId) return;

    try {
      const startDate = dateRange.start.toISOString().split('T')[0];
      const endDate = dateRange.end.toISOString().split('T')[0];

      const { data, error } = await supabase.rpc('get_agent_monthly_contract_status', {
        p_agent_id: agentId,
        p_start_date: startDate,
        p_end_date: endDate
      });

      if (error) {
        console.error('Error fetching monthly contract status:', error);
        return;
      }

      if (data && data.length > 0) {
        setMonthlyContractData(data[0]);
      }
    } catch (err) {
      console.error('Error in fetchMonthlyContractStatus:', err);
    }
  }, [agentId, dateRange]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    workSessions,
    stats,
    monthlyContractData,
    loading,
    error,
    refetch: fetchData,
  };
};

function calculateStats(sessions: WorkSessionData[], sickDaysCount: number, vacationDaysCount: number): AgentWorkStats {
  // Berücksichtige alle Tage außer Krankheit/Urlaub (inkl. fehlender Arbeitstage)
  const workDays = sessions.filter(s => 
    s.status === 'finished' || s.status === 'absent' || s.end_time !== null
  );
  
  const total_planned = workDays.reduce((sum, s) => sum + s.planned_hours, 0);
  const total_actual = workDays.reduce((sum, s) => sum + s.net_hours, 0);
  const total_delta = total_actual - total_planned; // Jetzt mit Minusstunden!

  const overtime_days = workDays
    .filter(s => s.delta_hours > 0)
    .map(s => ({ date: s.date, delta: s.delta_hours }))
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 5);

  const undertime_days = workDays
    .filter(s => s.delta_hours < 0)
    .map(s => ({ date: s.date, delta: s.delta_hours }))
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 5);

  const totalWorkDays = workDays.length;
  const avg_planned_per_day = totalWorkDays > 0 ? total_planned / totalWorkDays : 0;
  const avg_actual_per_day = totalWorkDays > 0 ? total_actual / totalWorkDays : 0;
  const fulfillment_rate = total_planned > 0 ? (total_actual / total_planned) * 100 : 0;

  return {
    total_planned,
    total_actual,
    total_delta,
    sick_days_count: sickDaysCount,
    vacation_days_count: vacationDaysCount,
    overtime_days,
    undertime_days,
    avg_planned_per_day,
    avg_actual_per_day,
    fulfillment_rate,
  };
}
