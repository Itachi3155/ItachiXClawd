// Type definitions for Time Tracking Management components

export interface WorkSessionData {
  id: string;
  agent_id: string;
  agent_name: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  status: string;
  gross_hours: number | null;
  net_hours: number | null;
  planned_hours: number | null;
  delta_hours: number | null;
  pause_small_total_minutes: number | null;
  pause_large_total_minutes: number | null;
  project_id: string;
}

export type AnomalyType = 
  | 'missing_end_time' 
  | 'missing_start_time'
  | 'missing_session'
  | 'overtime' 
  | 'negative_delta' 
  | 'pause_anomaly'
  | 'stale_session';

export type AnomalySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface AnomalySuggestion {
  field: string;
  suggestedValue: string | number | null;
  reason: string;
}

export interface Anomaly {
  id: string;
  session_id: string;
  agent_id: string;
  agent_name: string;
  project_name?: string;
  date: string;
  type: AnomalyType;
  severity: AnomalySeverity;
  description: string;
  suggestion: AnomalySuggestion | null;
}

export interface PlannedShift {
  agent_id: string;
  agent_name: string;
  date: string;
  shift_start: string;
  shift_end: string;
  shift_type: string;
}

export interface OverviewStats {
  totalPlannedHours: number;
  totalActualHours: number;
  deltaHours: number;
  anomalyCount: number;
  criticalAnomalyCount: number;
  openSessionsCount: number;
  totalSessions: number;
}

export interface FilterState {
  agentId: string;
  period: string;
  status: string;
  showOnlyAnomalies: boolean;
}

// Severity order for sorting (lower = more severe)
export const SEVERITY_ORDER: Record<AnomalySeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

// Anomaly type labels in German
export const ANOMALY_TYPE_LABELS: Record<AnomalyType, string> = {
  missing_end_time: 'Fehlende Endzeit',
  missing_start_time: 'Fehlende Startzeit',
  missing_session: 'Fehlende Session',
  overtime: 'Überlange Schicht',
  negative_delta: 'Negative Delta-Stunden',
  pause_anomaly: 'Pausenanomalie',
  stale_session: 'Veraltete Session',
};

// Severity labels and colors - using semantic tokens where possible
export const SEVERITY_CONFIG: Record<AnomalySeverity, { label: string; className: string; bgClassName: string }> = {
  critical: { 
    label: 'Kritisch', 
    className: 'text-destructive',
    bgClassName: 'bg-destructive/10 border-destructive/30'
  },
  high: { 
    label: 'Hoch', 
    className: 'text-amber-600 dark:text-amber-400',
    bgClassName: 'bg-amber-500/10 border-amber-500/30'
  },
  medium: { 
    label: 'Mittel', 
    className: 'text-yellow-600 dark:text-yellow-400',
    bgClassName: 'bg-yellow-500/10 border-yellow-500/30'
  },
  low: { 
    label: 'Niedrig', 
    className: 'text-muted-foreground',
    bgClassName: 'bg-muted/50 border-muted'
  },
};

/**
 * Parse time string (HH:MM or HH:MM:SS) to Date object for a given date
 */
function parseTimeToDate(timeStr: string, dateStr: string): Date {
  const [hours, minutes] = timeStr.split(':').map(Number);
  const date = new Date(dateStr);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

/**
 * Detect anomalies in work sessions and compare with planned shifts
 */
export function detectAnomalies(
  sessions: WorkSessionData[],
  plannedShifts?: PlannedShift[],
  projectName?: string
): Anomaly[] {
  const anomalies: Anomaly[] = [];
  const now = new Date();
  const today = now.toISOString().split('T')[0];

  // Check for missing sessions (agents who should be working but haven't clocked in)
  if (plannedShifts && plannedShifts.length > 0) {
    const sessionAgentIdsToday = new Set(
      sessions
        .filter(s => s.date === today)
        .map(s => s.agent_id)
    );

    plannedShifts
      .filter(shift => shift.date === today)
      .forEach(shift => {
        // Check if agent has a session for today
        if (!sessionAgentIdsToday.has(shift.agent_id)) {
          // Check if shift has already started
          const shiftStartTime = parseTimeToDate(shift.shift_start, today);
          
          if (now > shiftStartTime) {
            const minutesLate = Math.floor((now.getTime() - shiftStartTime.getTime()) / 60000);
            
            anomalies.push({
              id: `${shift.agent_id}-${shift.date}-missing_session`,
              session_id: '',
              agent_id: shift.agent_id,
              agent_name: shift.agent_name,
              project_name: projectName,
              date: shift.date,
              type: 'missing_session',
              severity: minutesLate > 60 ? 'critical' : 'high',
              description: `Nicht eingestempelt seit ${minutesLate} Minuten (Schichtbeginn: ${shift.shift_start})`,
              suggestion: null,
            });
          }
        }
      });
  }

  // Existing logic for work session anomalies
  sessions.forEach(session => {
    // 1. Fehlende Endzeit (Session älter als 14 Stunden)
    if (!session.end_time && session.start_time) {
      const startTime = new Date(session.start_time);
      const hoursElapsed = (now.getTime() - startTime.getTime()) / (1000 * 60 * 60);
      
      if (hoursElapsed > 14) {
        const suggestedEndTime = calculateSuggestedEndTime(session);
        anomalies.push({
          id: `${session.id}-missing_end`,
          session_id: session.id,
          agent_id: session.agent_id,
          agent_name: session.agent_name,
          project_name: projectName,
          date: session.date,
          type: 'missing_end_time',
          severity: 'critical',
          description: `Session ohne Endzeit seit über ${Math.floor(hoursElapsed)} Stunden`,
          suggestion: suggestedEndTime ? {
            field: 'end_time',
            suggestedValue: suggestedEndTime,
            reason: 'Vorgeschlagene Endzeit basierend auf geplanten Stunden'
          } : null,
        });
      }
    }

    // 2. Überlange Schicht (> 12 Stunden)
    if (session.gross_hours && session.gross_hours > 12) {
      anomalies.push({
        id: `${session.id}-overtime`,
        session_id: session.id,
        agent_id: session.agent_id,
        agent_name: session.agent_name,
        project_name: projectName,
        date: session.date,
        type: 'overtime',
        severity: 'high',
        description: `${session.gross_hours.toFixed(1)}h gearbeitet (Soll: ${session.planned_hours?.toFixed(1) || '8'}h)`,
        suggestion: null,
      });
    }

    // 3. Negative Delta (mehr als 2 Stunden unter Soll)
    if (session.delta_hours && session.delta_hours < -2 && session.end_time) {
      anomalies.push({
        id: `${session.id}-negative_delta`,
        session_id: session.id,
        agent_id: session.agent_id,
        agent_name: session.agent_name,
        project_name: projectName,
        date: session.date,
        type: 'negative_delta',
        severity: 'medium',
        description: `${session.delta_hours.toFixed(1)}h unter Soll`,
        suggestion: null,
      });
    }

    // 4. Fehlende Startzeit (aber nicht absent)
    if (!session.start_time && session.status !== 'absent' && session.status !== 'vacation' && session.status !== 'sick') {
      anomalies.push({
        id: `${session.id}-missing_start`,
        session_id: session.id,
        agent_id: session.agent_id,
        agent_name: session.agent_name,
        project_name: projectName,
        date: session.date,
        type: 'missing_start_time',
        severity: 'high',
        description: 'Session ohne Startzeit erstellt',
        suggestion: null,
      });
    }

    // 5. Pausenanomalie (große Pause > 120 Minuten)
    if (session.pause_large_total_minutes && session.pause_large_total_minutes > 120) {
      anomalies.push({
        id: `${session.id}-pause_anomaly`,
        session_id: session.id,
        agent_id: session.agent_id,
        agent_name: session.agent_name,
        project_name: projectName,
        date: session.date,
        type: 'pause_anomaly',
        severity: 'low',
        description: `Ungewöhnlich lange Pause: ${session.pause_large_total_minutes} Minuten`,
        suggestion: {
          field: 'pause_large_total_minutes',
          suggestedValue: 30,
          reason: 'Standard-Pausenzeit: 30 Minuten'
        },
      });
    }
  });

  // Sort by severity
  return anomalies.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/**
 * Calculate suggested end time based on planned hours
 */
function calculateSuggestedEndTime(session: WorkSessionData): string | null {
  if (!session.start_time || !session.planned_hours) return null;
  
  const startTime = new Date(session.start_time);
  const endTime = new Date(startTime.getTime() + session.planned_hours * 60 * 60 * 1000);
  
  return endTime.toISOString();
}

/**
 * Calculate overview statistics from sessions
 */
export function calculateOverviewStats(sessions: WorkSessionData[], anomalies: Anomaly[]): OverviewStats {
  const openSessions = sessions.filter(s => !s.end_time && s.start_time);
  
  const totalPlannedHours = sessions.reduce((sum, s) => sum + (s.planned_hours || 0), 0);
  const totalActualHours = sessions.reduce((sum, s) => sum + (s.net_hours || 0), 0);
  const criticalAnomalies = anomalies.filter(a => a.severity === 'critical');

  return {
    totalPlannedHours,
    totalActualHours,
    deltaHours: totalActualHours - totalPlannedHours,
    anomalyCount: anomalies.length,
    criticalAnomalyCount: criticalAnomalies.length,
    openSessionsCount: openSessions.length,
    totalSessions: sessions.length,
  };
}
