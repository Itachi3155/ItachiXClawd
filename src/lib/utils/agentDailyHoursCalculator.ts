import { supabase } from '@/integrations/supabase/client';
import { format, eachDayOfInterval, getDay } from 'date-fns';
import { de } from 'date-fns/locale';
import { DayStatus } from '@/lib/constants/statusTypes';

export interface DayTimeRecord {
  date: string;
  dayName: string;
  plannedHours: number;
  actualHours: number;
  paidBreakMinutes: number;
  unpaidBreakMinutes: number;
  delta: number;
  status: DayStatus;
  shiftStart: string | null;
  shiftEnd: string | null;
  actualStart: string | null;
  actualEnd: string | null;
}

export interface DailyHoursResult {
  days: DayTimeRecord[];
  totals: {
    plannedHours: number;
    actualHours: number;
    paidBreakMinutes: number;
    unpaidBreakMinutes: number;
    delta: number;
    workedDays: number;
    plannedDays: number;
  };
}

interface WeeklySchedule {
  id: string;
  week_start: string;
  shift_type: string;
  shift_start: string | null;
  shift_end: string | null;
  work_days: number[] | null;
  day_off: number;
  planned_large_break_duration: number | null;
}

interface ShiftOverride {
  date: string;
  shift_start: string;
  shift_end: string;
  shift_type: string;
}

function calculateHoursFromShift(shiftStart: string | null, shiftEnd: string | null, breakDurationMinutes: number = 30): number {
  if (!shiftStart || !shiftEnd) return 0;
  
  const [startH, startM] = shiftStart.split(':').map(Number);
  const [endH, endM] = shiftEnd.split(':').map(Number);
  
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;
  
  const netMinutes = Math.max(0, endMinutes - startMinutes - breakDurationMinutes);
  return netMinutes / 60;
}

function findScheduleForDate(date: Date, schedules: WeeklySchedule[]): WeeklySchedule | null {
  const dateStr = format(date, 'yyyy-MM-dd');
  
  // Find the schedule where week_start <= date
  const sortedSchedules = [...schedules].sort((a, b) => 
    new Date(b.week_start).getTime() - new Date(a.week_start).getTime()
  );
  
  for (const schedule of sortedSchedules) {
    if (schedule.week_start <= dateStr) {
      return schedule;
    }
  }
  
  return null;
}

function isWorkDay(date: Date, schedule: WeeklySchedule): boolean {
  const dayOfWeek = getDay(date);
  // Convert Sunday (0) to 7 for European format
  const europeanDay = dayOfWeek === 0 ? 7 : dayOfWeek;
  
  // Check if it's the day off
  if (schedule.day_off === europeanDay) {
    return false;
  }
  
  // Check work_days array if present
  if (schedule.work_days && schedule.work_days.length > 0) {
    return schedule.work_days.includes(europeanDay);
  }
  
  // Default: Mon-Sat (1-6) are work days
  return europeanDay >= 1 && europeanDay <= 6;
}

export async function calculateAgentDailyHours(
  agentId: string,
  startDate: Date,
  endDate: Date
): Promise<DailyHoursResult> {
  const startDateStr = format(startDate, 'yyyy-MM-dd');
  const endDateStr = format(endDate, 'yyyy-MM-dd');

  // Fetch all required data in parallel
  const [schedulesRes, overridesRes, vacationsRes, sickDaysRes, sessionsRes] = await Promise.all([
    supabase
      .from('weekly_schedules')
      .select('id, week_start, shift_type, shift_start, shift_end, work_days, day_off, planned_large_break_duration')
      .eq('agent_id', agentId)
      .lte('week_start', endDateStr)
      .order('week_start', { ascending: false }),
    
    supabase
      .from('shift_overrides')
      .select('date, shift_start, shift_end, shift_type')
      .eq('agent_id', agentId)
      .gte('date', startDateStr)
      .lte('date', endDateStr),
    
    supabase
      .from('vacations')
      .select('start_date, end_date')
      .eq('agent_id', agentId)
      .eq('status', 'approved')
      .lte('start_date', endDateStr)
      .gte('end_date', startDateStr),
    
    supabase
      .from('sick_days')
      .select('date')
      .eq('agent_id', agentId)
      .gte('date', startDateStr)
      .lte('date', endDateStr),
    
    supabase
      .from('work_sessions')
      .select('date, start_time, end_time, net_hours, pause_small_total_minutes, pause_large_total_minutes')
      .eq('agent_id', agentId)
      .gte('date', startDateStr)
      .lte('date', endDateStr)
      .not('start_time', 'is', null)
  ]);

  const schedules = (schedulesRes.data || []) as WeeklySchedule[];
  const overrides = (overridesRes.data || []) as ShiftOverride[];
  const vacations = vacationsRes.data || [];
  const sickDays = new Set((sickDaysRes.data || []).map(s => s.date));
  const sessions = sessionsRes.data || [];

  // Create lookup maps
  const overrideMap = new Map(overrides.map(o => [o.date, o]));
  const sessionMap = new Map(sessions.map(s => [s.date, s]));

  // Check if date is in vacation range
  const isVacationDay = (dateStr: string): boolean => {
    return vacations.some(v => dateStr >= v.start_date && dateStr <= v.end_date);
  };

  // Generate all days in range
  const allDays = eachDayOfInterval({ start: startDate, end: endDate });
  
  const days: DayTimeRecord[] = [];
  let totalPlanned = 0;
  let totalActual = 0;
  let totalPaidBreak = 0;
  let totalUnpaidBreak = 0;
  let workedDays = 0;
  let plannedDays = 0;

  const today = format(new Date(), 'yyyy-MM-dd');

  for (const day of allDays) {
    const dateStr = format(day, 'yyyy-MM-dd');
    const dayName = format(day, 'EEEE', { locale: de });
    
    const session = sessionMap.get(dateStr);
    const override = overrideMap.get(dateStr);
    const schedule = findScheduleForDate(day, schedules);
    
    const isSick = sickDays.has(dateStr);
    const isVacation = isVacationDay(dateStr);
    const isPast = dateStr < today;
    const isToday = dateStr === today;
    
    let plannedHours = 0;
    let shiftStart: string | null = null;
    let shiftEnd: string | null = null;
    let status: DayStatus = 'no_schedule';
    let hasPlannedShift = false;

    // Calculate planned hours and determine base status
    if (isSick) {
      status = 'sick';
      plannedHours = 0;
    } else if (isVacation) {
      status = 'vacation';
      plannedHours = 0;
    } else if (override) {
      shiftStart = override.shift_start;
      shiftEnd = override.shift_end;
      const breakDur = schedule?.planned_large_break_duration ?? 30;
      plannedHours = calculateHoursFromShift(shiftStart, shiftEnd, breakDur);
      hasPlannedShift = true;
      plannedDays++;
    } else if (schedule && isWorkDay(day, schedule)) {
      shiftStart = schedule.shift_start;
      shiftEnd = schedule.shift_end;
      plannedHours = calculateHoursFromShift(shiftStart, shiftEnd, schedule.planned_large_break_duration ?? 30);
      hasPlannedShift = true;
      plannedDays++;
    } else if (schedule) {
      status = 'day_off';
    }

    // Get actual hours from session
    const actualHours = session?.net_hours || 0;
    const paidBreakMinutes = session?.pause_small_total_minutes || 0;
    const unpaidBreakMinutes = session?.pause_large_total_minutes || 0;
    
    // Format actual times
    let actualStart: string | null = null;
    let actualEnd: string | null = null;
    
    if (session?.start_time) {
      actualStart = format(new Date(session.start_time), 'HH:mm');
    }
    if (session?.end_time) {
      actualEnd = format(new Date(session.end_time), 'HH:mm');
    }

    // Determine final status based on session and date
    if (session) {
      workedDays++;
      const sessionStatus = (session as any).status as string | undefined;
      
      if (isToday && sessionStatus && !['finished', 'logged_out'].includes(sessionStatus)) {
        // Today and still active - show live status
        status = sessionStatus as DayStatus;
      } else {
        // Finished session or past day
        status = 'worked';
      }
    } else if (hasPlannedShift && status !== 'sick' && status !== 'vacation') {
      // Was planned but no session
      if (isPast) {
        status = 'absent'; // Past day without work = absent
      } else {
        status = 'planned'; // Today or future = still planned
      }
    }

    // Only include days that are relevant
    const isRelevantDay = status !== 'no_schedule' && status !== 'day_off';
    
    if (isRelevantDay || session) {
      const delta = actualHours - plannedHours;
      
      days.push({
        date: dateStr,
        dayName,
        plannedHours,
        actualHours,
        paidBreakMinutes,
        unpaidBreakMinutes,
        delta,
        status,
        shiftStart,
        shiftEnd,
        actualStart,
        actualEnd
      });

      totalPlanned += plannedHours;
      totalActual += actualHours;
      totalPaidBreak += paidBreakMinutes;
      totalUnpaidBreak += unpaidBreakMinutes;
    }
  }

  return {
    days,
    totals: {
      plannedHours: totalPlanned,
      actualHours: totalActual,
      paidBreakMinutes: totalPaidBreak,
      unpaidBreakMinutes: totalUnpaidBreak,
      delta: totalActual - totalPlanned,
      workedDays,
      plannedDays
    }
  };
}
