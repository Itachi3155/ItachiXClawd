import { HourlyDistribution, WeeklyDistributionCell } from '@/components/shift-coverage/types';
import { addDays, format, startOfWeek } from 'date-fns';
import { de } from 'date-fns/locale';

/**
 * Berechne dynamische Thresholds basierend auf Gleichverteilung
 */
export function calculateThresholds(data: HourlyDistribution[]): {
  balanced: { min: number; max: number };
  high: number;
  low: number;
} {
  const activeHours = data.filter(h => h.agents_working > 0).length;
  if (activeHours === 0) {
    return { balanced: { min: 0, max: 100 }, high: 100, low: 0 };
  }
  
  const expected = 100 / activeHours;
  
  return {
    balanced: {
      min: expected * 0.7,
      max: expected * 1.3
    },
    high: expected * 1.3,
    low: expected * 0.7
  };
}

/**
 * Status basierend auf dynamischen Thresholds
 */
export function getDistributionStatus(
  distribution: number, 
  thresholds: ReturnType<typeof calculateThresholds>
): 'balanced' | 'high' | 'low' {
  if (distribution >= thresholds.high) return 'high';
  if (distribution <= thresholds.low) return 'low';
  return 'balanced';
}

/**
 * Hybrid-Farbcodierung für Schichtabdeckung
 * - MIT Peak-Zeit: Basierend auf required_agents (85-115% Toleranz)
 * - OHNE Peak-Zeit: Basierend auf Team-Auslastung (35-75% Toleranz)
 */
export function getDistributionStatusHybrid(
  agentsWorking: number,
  totalAgents: number,
  requiredAgents?: number
): 'balanced' | 'high' | 'low' {
  // Fall 1: Peak-Zeit definiert
  if (requiredAgents && requiredAgents > 0) {
    const coveragePercent = (agentsWorking / requiredAgents) * 100;
    
    if (coveragePercent < 85) return 'low';      // Rot: < 85% der Vorgabe
    if (coveragePercent > 115) return 'high';    // Gelb: > 115% der Vorgabe
    return 'balanced';                            // Grün: 85-115%
  }
  
  // Fall 2: Keine Peak-Zeit → Fallback
  const teamUtilizationPercent = (agentsWorking / totalAgents) * 100;
  
  if (teamUtilizationPercent < 35) return 'low';    // Rot: < 35% vom Team
  if (teamUtilizationPercent > 75) return 'high';   // Gelb: > 75% vom Team
  return 'balanced';                                 // Grün: 35-75%
}

/**
 * Aggregates distribution data for an entire week into a 7x24 matrix
 */
export function aggregateWeeklyDistribution(
  weeklyData: Map<string, HourlyDistribution[]>,
  weekStart: Date
): WeeklyDistributionCell[] {
  const cells: WeeklyDistributionCell[] = [];
  const dayNames = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

  for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
    const date = addDays(weekStart, dayIndex);
    const dateKey = format(date, 'yyyy-MM-dd');
    const dayDistribution = weeklyData.get(dateKey) || [];
    
    // Each 30-minute slot becomes its own cell
    dayDistribution.forEach((hourData) => {
      cells.push({
        day: dayNames[dayIndex],
        dayIndex,
        hour: hourData.hour, // Keep "08:30" format
        agents_working: hourData.agents_working,
        total_agents: hourData.total_agents,
        distribution: hourData.distribution,
        required_agents: hourData.required_agents,
        coverage_percent: hourData.coverage_percent,
        status: hourData.status,
        date
      });
    });
  }

  return cells;
}

/**
 * Farben für Distribution-Status
 */
export function getDistributionColor(status: 'balanced' | 'high' | 'low'): string {
  switch (status) {
    case 'balanced': return '#22c55e'; // Grün
    case 'high': return '#eab308';     // Gelb (zu viele)
    case 'low': return '#ef4444';      // Rot (zu wenige)
  }
}

/**
 * Gets background color for heatmap cells (distribution)
 */
export function getHeatmapColor(distribution: number, status: 'balanced' | 'high' | 'low'): string {
  return getDistributionColor(status);
}

/**
 * Gets status icon for distribution
 */
export function getStatusIcon(status: 'balanced' | 'high' | 'low'): string {
  return '';
}

/**
 * Gets status label in German
 */
export function getStatusLabel(status: 'balanced' | 'high' | 'low'): string {
  switch (status) {
    case 'balanced': return 'Ausgeglichen';
    case 'high': return 'Überbesetzt';
    case 'low': return 'Unterbesetzt';
  }
}

/**
 * Calculates average distribution for an array of hourly data
 */
export function calculateAverageDistribution(data: HourlyDistribution[]): number {
  if (data.length === 0) return 0;
  const sum = data.reduce((acc, hour) => acc + hour.distribution, 0);
  return Math.round((sum / data.length) * 10) / 10;
}

/**
 * Gets the start of the week (Monday) for a given date
 */
export function getWeekStart(date: Date): Date {
  return startOfWeek(date, { weekStartsOn: 1 }); // 1 = Monday
}
