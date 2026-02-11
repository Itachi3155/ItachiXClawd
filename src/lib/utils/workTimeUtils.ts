import { SHIFT_TIMES, SHIFT_LABELS, getShiftLabelWithTime, getShiftHours } from '@/lib/constants/shiftColors';
import { DEFAULTS } from '@/lib/constants';
import { calculateHours, calculateProductiveTime } from './dateUtils';
import type { ShiftType } from '@/lib/constants/shiftColors';

/**
 * Get shift configuration - uses central shiftColors.ts
 */
export function getShiftConfig(shiftType: string) {
  const times = SHIFT_TIMES[shiftType as ShiftType];
  return times || {
    start: '09:00',
    end: '17:00',
    hours: DEFAULTS.WORK_HOURS_PER_DAY
  };
}

/**
 * Calculate planned hours for a shift - uses central shiftColors.ts
 */
export function calculatePlannedHours(shiftType: string): number {
  return getShiftHours(shiftType as ShiftType) || DEFAULTS.WORK_HOURS_PER_DAY;
}

/**
 * Get shift display name - uses central shiftColors.ts
 * @deprecated Use getShiftLabelWithTime() from @/lib/constants/shiftColors instead
 */
export function getShiftDisplayName(shiftType: string): string {
  return getShiftLabelWithTime(shiftType as ShiftType);
}

/**
 * Calculate work session metrics
 */
export function calculateWorkSessionMetrics(session: {
  start_time: string | null;
  end_time: string | null;
  small_pauses?: Array<{ start: string; end: string }>;
  large_pauses?: Array<{ start: string; end: string }>;
  planned_hours?: number;
}) {
  const grossHours = session.start_time && session.end_time 
    ? calculateHours(session.start_time, session.end_time) 
    : 0;
    
  // Calculate pause hours from JSONB arrays
  // WICHTIG: Nur GROSSE Pausen werden abgezogen (kleine Pausen sind bezahlt)
  let largePauseHours = 0;
  if (session.large_pauses) {
    largePauseHours = session.large_pauses.reduce((acc, pause) => {
      return acc + calculateHours(pause.start, pause.end);
    }, 0);
  }
  
  // Net hours = gross - large pauses only
  const netHours = grossHours - largePauseHours;
  const plannedHours = session.planned_hours || DEFAULTS.WORK_HOURS_PER_DAY;
  const deltaHours = netHours - plannedHours;
  
  // Calculate total pause hours for display purposes
  let totalPauseHours = largePauseHours;
  if (session.small_pauses) {
    totalPauseHours += session.small_pauses.reduce((acc, pause) => {
      return acc + calculateHours(pause.start, pause.end);
    }, 0);
  }
  
  // Produktivzeit = Brutto - ALLE Pausen
  const productiveHours = Math.max(0, grossHours - totalPauseHours);
  
  return {
    grossHours,
    netHours,
    productiveHours,
    pauseHours: totalPauseHours,
    plannedHours,
    deltaHours,
  };
}

/**
 * Get work session status display
 */
export function getSessionStatusDisplay(status: string): { text: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' } {
  const statusMap: Record<string, { text: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
    logged_out: { text: 'Nicht eingestempelt', variant: 'outline' },
    logged_in: { text: 'Eingestempelt', variant: 'default' },
    small_pause: { text: 'Kleine Pause', variant: 'secondary' },
    large_pause: { text: 'Große Pause', variant: 'secondary' },
    finished: { text: 'Beendet', variant: 'destructive' },
  };
  
  return statusMap[status] || { text: status, variant: 'outline' };
}

/**
 * Check if session can be modified
 */
export function canModifySession(session: {
  status: string;
  start_time: string | null;
  end_time: string | null;
}): boolean {
  // Can't modify finished sessions or sessions without start time
  if (session.status === 'finished' || !session.start_time) {
    return false;
  }
  
  return true;
}

/**
 * Calculate total working hours for a period
 */
export function calculateTotalWorkingHours(sessions: Array<{
  net_hours?: number;
  planned_hours?: number;
}>): {
  totalActual: number;
  totalPlanned: number;
  totalDelta: number;
} {
  const totals = sessions.reduce(
    (acc, session) => ({
      totalActual: acc.totalActual + (session.net_hours || 0),
      totalPlanned: acc.totalPlanned + (session.planned_hours || 0),
    }),
    { totalActual: 0, totalPlanned: 0 }
  );
  
  return {
    ...totals,
    totalDelta: totals.totalActual - totals.totalPlanned,
  };
}

/**
 * Format work hours with plus/minus indication
 */
export function formatWorkHours(hours: number): string {
  const sign = hours >= 0 ? '+' : '';
  return `${sign}${hours.toFixed(2)}h`;
}

/**
 * Get work status color based on delta hours
 */
export function getWorkStatusColor(deltaHours: number): string {
  if (deltaHours > 0.5) return 'text-success';
  if (deltaHours < -0.5) return 'text-destructive';
  return 'text-muted-foreground';
}