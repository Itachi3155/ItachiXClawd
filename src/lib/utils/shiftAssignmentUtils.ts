import { format } from 'date-fns';

/**
 * Calculate the week start (Monday) for a given date
 */
export function getWeekStart(date: Date): string {
  const dayOfWeek = date.getDay();
  const mondayOffset = (dayOfWeek + 6) % 7; // Convert Sunday=0 to Monday=0
  const weekStartDate = new Date(date);
  weekStartDate.setDate(date.getDate() - mondayOffset);
  return format(weekStartDate, 'yyyy-MM-dd');
}

/**
 * Map template shift names to valid database shift_type values
 * Compatible mit weekly_schedules.shift_type constraint
 */
export function mapShiftNameToDbType(shiftName: string): string {
  const normalized = shiftName.toLowerCase().trim();
  
  // Samstagsschichten (müssen VOR generischen Checks)
  if (normalized.includes('samstag')) {
    if (normalized.includes('früh')) return 'Frühschicht';
    if (normalized.includes('spät')) return 'Spätschicht';
    if (normalized.includes('mittel')) return 'Mittelschicht';
  }
  
  // Hauptschichten (alle Varianten inkl. Nummern)
  if (normalized.includes('früh')) return 'Frühschicht';
  if (normalized.includes('mittel')) return 'Mittelschicht';
  if (normalized.includes('spät')) return 'Spätschicht';
  
  // Teilzeitschichten
  if (normalized.includes('teilzeit')) {
    if (normalized.includes('4')) return 'Teilzeit_4h';
    if (normalized.includes('6')) return 'Teilzeit_6h';
    return 'Teilzeit';
  }
  
  // Spezialschichten
  if (normalized.includes('nacht')) return 'Nachtschicht';
  if (normalized.includes('wochenende') || normalized.includes('bereitschaft')) return 'Wochenende';
  
  // Status-Schichten
  if (normalized.includes('frei')) return 'Frei';
  if (normalized.includes('krank')) return 'Krank';
  if (normalized.includes('urlaub')) return 'Urlaub';
  if (normalized.includes('nicht_geplant') || normalized.includes('nicht geplant')) return 'Nicht_geplant';
  
  // Default fallback mit Warning
  console.warn(`⚠️ Unbekannter Schichttyp: "${shiftName}", verwende Fallback "Frühschicht"`);
  return 'Frühschicht';
}

/**
 * Check if an agent has a conflict on a specific date
 */
export interface ConflictCheckData {
  sickDays: Set<string>;
  vacations: Array<{ start: string; end: string }>;
  existingSchedules: Array<{ agent_id: string; week_start: string; day_off: number }>;
}

export function hasConflictOnDate(
  agentId: string,
  date: Date,
  conflictData: ConflictCheckData
): { hasConflict: boolean; reason?: string } {
  const dateStr = format(date, 'yyyy-MM-dd');
  const dayOfWeek = date.getDay() === 0 ? 7 : date.getDay(); // ISO-8601: Sunday = 7

  // Check sick days
  if (conflictData.sickDays.has(dateStr)) {
    return { hasConflict: true, reason: 'Krank' };
  }

  // Check vacations
  const hasVacation = conflictData.vacations.some(
    v => v.start <= dateStr && v.end >= dateStr
  );
  if (hasVacation) {
    return { hasConflict: true, reason: 'Urlaub' };
  }

  // Check day off in schedule
  const schedule = conflictData.existingSchedules.find(
    s => s.agent_id === agentId && s.week_start <= dateStr
  );
  if (schedule && schedule.day_off === dayOfWeek) {
    return { hasConflict: true, reason: 'Freier Tag' };
  }

  return { hasConflict: false };
}

/**
 * Create a batch of schedule inserts optimized for performance
 */
export interface ScheduleInsertData {
  agent_id: string;
  week_start: string;
  shift_type: string;
  shift_start: string;
  shift_end: string;
  break_start: string;
  break_end: string;
  day_off: number;
  work_days: number[];
  created_by: string;
}

export function createScheduleBatch(
  agentIds: string[],
  weekStart: string,
  shiftConfig: {
    type: string;
    start: string;
    end: string;
    breakStart?: string;
    breakEnd?: string;
    dayOff?: number;
    workDays?: number[];
  },
  createdBy: string
): ScheduleInsertData[] {
  const mappedShiftType = mapShiftNameToDbType(shiftConfig.type);
  
  return agentIds.map(agentId => ({
    agent_id: agentId,
    week_start: weekStart,
    shift_type: mappedShiftType,
    shift_start: shiftConfig.start,
    shift_end: shiftConfig.end,
    break_start: shiftConfig.breakStart || '12:00',
    break_end: shiftConfig.breakEnd || '12:30',
    day_off: shiftConfig.dayOff || 7, // Default: Sunday
    work_days: shiftConfig.workDays || [1, 2, 3, 4, 5, 6],
    created_by: createdBy,
  }));
}
