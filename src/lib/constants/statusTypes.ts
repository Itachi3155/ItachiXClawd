// Live Session Status (aus work_sessions.status)
export const SESSION_STATUS = {
  WORKING: 'working',
  PAUSE_SMALL: 'pause_small',
  PAUSE_LARGE: 'pause_large',
  LOGGED_OUT: 'logged_out',
  FINISHED: 'finished',
} as const;

// Tagesbasierter Status (fuer historische Ansichten)
export const DAY_STATUS = {
  WORKED: 'worked',
  WORKING: 'working',
  PAUSE_SMALL: 'pause_small',
  PAUSE_LARGE: 'pause_large',
  PLANNED: 'planned',
  ABSENT: 'absent',
  VACATION: 'vacation',
  SICK: 'sick',
  DAY_OFF: 'day_off',
  NO_SCHEDULE: 'no_schedule',
} as const;

// Einheitliche Labels (Deutsch)
export const STATUS_LABELS: Record<string, string> = {
  working: 'Aktiv',
  pause_small: 'Kleine Pause',
  pause_large: 'Grosse Pause',
  paused_small: 'Kleine Pause',
  paused_large: 'Grosse Pause',
  logged_out: 'Abgemeldet',
  finished: 'Beendet',
  worked: 'Gearbeitet',
  planned: 'Geplant',
  absent: 'Nicht gearbeitet',
  vacation: 'Urlaub',
  sick: 'Krank',
  day_off: 'Frei',
  no_schedule: 'Kein Plan',
} as const;

// Einheitliche Farben (nutzt semantic tokens wo moeglich)
export const STATUS_COLORS: Record<string, string> = {
  working: 'bg-green-500/10 text-green-600 border-green-500/20',
  pause_small: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  pause_large: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
  paused_small: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  paused_large: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
  logged_out: 'bg-muted text-muted-foreground border-border',
  finished: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  worked: 'bg-green-500/10 text-green-600 border-green-500/20',
  planned: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  absent: 'bg-red-500/10 text-red-600 border-red-500/20',
  vacation: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  sick: 'bg-red-500/10 text-red-600 border-red-500/20',
  day_off: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  no_schedule: 'bg-muted text-muted-foreground border-border',
} as const;

export type SessionStatus = typeof SESSION_STATUS[keyof typeof SESSION_STATUS];
export type DayStatus = typeof DAY_STATUS[keyof typeof DAY_STATUS];
