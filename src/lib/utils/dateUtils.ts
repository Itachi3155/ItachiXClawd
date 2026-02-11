import { format, parseISO, isValid, startOfWeek, endOfWeek, addDays } from 'date-fns';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { de } from 'date-fns/locale';
import { DATE_FORMATS } from '@/lib/constants';

const BERLIN_TZ = 'Europe/Berlin';

/**
 * Format date for display
 */
export function formatDisplayDate(date: string | Date): string {
  try {
    const dateObj = typeof date === 'string' ? parseISO(date) : date;
    return isValid(dateObj) ? format(dateObj, DATE_FORMATS.DISPLAY, { locale: de }) : 'Invalid Date';
  } catch {
    return 'Invalid Date';
  }
}

/**
 * Format date with time for display
 */
export function formatDisplayDateTime(date: string | Date): string {
  try {
    const dateObj = typeof date === 'string' ? parseISO(date) : date;
    return isValid(dateObj) ? format(dateObj, DATE_FORMATS.DISPLAY_WITH_TIME, { locale: de }) : 'Invalid Date';
  } catch {
    return 'Invalid Date';
  }
}

/**
 * Format time only
 */
export function formatTime(date: string | Date): string {
  try {
    const dateObj = typeof date === 'string' ? parseISO(date) : date;
    return isValid(dateObj) ? format(dateObj, DATE_FORMATS.TIME, { locale: de }) : '';
  } catch {
    return '';
  }
}

/**
 * Format date for ISO string (database)
 */
export function formatISODate(date: Date): string {
  return format(date, DATE_FORMATS.ISO);
}

/**
 * Get current date as ISO string
 */
export function getCurrentISODate(): string {
  return formatISODate(new Date());
}

/**
 * Get week range (Monday to Sunday)
 */
export function getWeekRange(date: Date) {
  const start = startOfWeek(date, { weekStartsOn: 1 }); // Monday
  const end = endOfWeek(date, { weekStartsOn: 1 }); // Sunday
  
  return {
    start: formatISODate(start),
    end: formatISODate(end),
    startDate: start,
    endDate: end,
  };
}

/**
 * Get days of the week for a given date
 */
export function getWeekDays(date: Date) {
  const start = startOfWeek(date, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * Check if date is today
 */
export function isToday(date: string | Date): boolean {
  const today = new Date();
  const checkDate = typeof date === 'string' ? parseISO(date) : date;
  
  return formatISODate(today) === formatISODate(checkDate);
}

/**
 * Check if date is in the past (before today)
 */
export function isPastDate(date: string | Date): boolean {
  const today = new Date();
  const checkDate = typeof date === 'string' ? parseISO(date) : date;
  
  // Setze beide Daten auf Mitternacht für korrekten Vergleich
  today.setHours(0, 0, 0, 0);
  const checkDateNormalized = new Date(checkDate);
  checkDateNormalized.setHours(0, 0, 0, 0);
  
  return checkDateNormalized < today;
}

/**
 * Calculate duration between two dates in hours
 */
export function calculateHours(startTime: string | Date, endTime: string | Date): number {
  try {
    const start = typeof startTime === 'string' ? parseISO(startTime) : startTime;
    const end = typeof endTime === 'string' ? parseISO(endTime) : endTime;
    
    if (!isValid(start) || !isValid(end)) return 0;
    
    const diffMs = end.getTime() - start.getTime();
    return Math.max(0, diffMs / (1000 * 60 * 60)); // Convert to hours
  } catch {
    return 0;
  }
}

/**
 * Calculate productive time (gross time minus all pauses)
 */
export function calculateProductiveTime(
  startTime: string | null,
  endTime: string | null,
  pauseSmallStart: string | null,
  pauseSmallEnd: string | null,
  pauseLargeStart: string | null,
  pauseLargeEnd: string | null
): number {
  if (!startTime || !endTime) return 0;
  
  const grossHours = calculateHours(startTime, endTime);
  let pauseHours = 0;
  
  // Small pause
  if (pauseSmallStart && pauseSmallEnd) {
    pauseHours += calculateHours(pauseSmallStart, pauseSmallEnd);
  }
  
  // Large pause
  if (pauseLargeStart && pauseLargeEnd) {
    pauseHours += calculateHours(pauseLargeStart, pauseLargeEnd);
  }
  
  return Math.max(0, grossHours - pauseHours);
}

/**
 * Format duration in hours to readable string
 */
export function formatDuration(hours: number): string {
  if (hours === 0) return '0:00';
  
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  
  return `${h}:${m.toString().padStart(2, '0')}`;
}

/**
 * Parse time string (HH:mm) to hours decimal
 */
export function parseTimeToHours(timeString: string): number {
  try {
    const [hours, minutes] = timeString.split(':').map(Number);
    return hours + (minutes / 60);
  } catch {
    return 0;
  }
}

/**
 * Get current time in Berlin timezone as ISO string
 */
export function getBerlinNow(): string {
  return fromZonedTime(new Date(), BERLIN_TZ).toISOString();
}

/**
 * Convert UTC date to Berlin time and format as time (HH:mm)
 */
export function formatBerlinTime(utcDate: string | Date | null): string {
  if (!utcDate) return '';
  try {
    const dateObj = typeof utcDate === 'string' ? parseISO(utcDate) : utcDate;
    if (!isValid(dateObj)) return '';
    const berlinDate = toZonedTime(dateObj, BERLIN_TZ);
    return format(berlinDate, 'HH:mm');
  } catch {
    return '';
  }
}

/**
 * Convert UTC date to Berlin time and format as datetime
 */
export function formatBerlinDateTime(utcDate: string | Date | null): string {
  if (!utcDate) return '';
  try {
    const dateObj = typeof utcDate === 'string' ? parseISO(utcDate) : utcDate;
    if (!isValid(dateObj)) return '';
    const berlinDate = toZonedTime(dateObj, BERLIN_TZ);
    return format(berlinDate, DATE_FORMATS.DISPLAY_WITH_TIME, { locale: de });
  } catch {
    return '';
  }
}

/**
 * Combine date and time (in Berlin timezone) to UTC ISO string
 */
export function combineDateTimeBerlin(date: string, time: string): string {
  const localDateTime = `${date}T${time}:00`;
  const zonedDate = fromZonedTime(localDateTime, BERLIN_TZ);
  return zonedDate.toISOString();
}