// Application constants
export const APP_NAME = 'FLINE.Cloud';
export const APP_DESCRIPTION = 'Sales Portal';

// Route Constants
export const ROUTES = {
  HOME: '/',
  AUTH: '/auth',
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  
  // Agent Routes
  AGENT: {
    NEUIGKEITEN: '/neuigkeiten',
    TIME_TRACKING: '/agent-time-tracking',
    SALES: '/agent-sales',
    SCHEDULE: '/agent-schedule',
    VACATION_REQUEST: '/vacation-request',
  },
  
  // Teamleader Routes
  TEAMLEADER: {
    TEAM_OVERVIEW: '/team-overview',
    TIME_TRACKING: '/teamleader-time-tracking',
    RANKING: '/teamleader-ranking',
    SALES_ENTRY: '/sales-entry',
    WEEKLY_SCHEDULE: '/weekly-schedule',
    TEAM_MANAGEMENT: '/team-management-detail',
  },
  
  // HR Routes
  HR: {
    MANAGEMENT: '/hr-management',
    PROJECT_OVERVIEW: '/project-overview',
    TIME_TRACKING: '/hr-time-tracking',
    VACATION_REQUESTS: '/vacation-requests',
    STATISTICS: '/statistics',
  }
} as const;

// User Roles
export const USER_ROLES = {
  HR: 'hr',
  TEAMLEADER: 'teamleader',
  AGENT: 'agent',
} as const;

// Database User Roles (for compatibility)
export const DB_USER_ROLES = {
  HR: 'HR',
  TEAMLEADER: 'TEAMLEADER',
  AGENT: 'AGENT',
} as const;

// Work Session Status
export const WORK_SESSION_STATUS = {
  LOGGED_OUT: 'logged_out',
  WORKING: 'working',
  SMALL_PAUSE: 'pause_small',
  LARGE_PAUSE: 'pause_large',
  FINISHED: 'finished',
} as const;

// Shift Types - DEPRECATED: Use @/lib/constants/shiftColors instead
// Kept only for backward compatibility
export const SHIFT_TYPES = {
  FRUEH: 'Frühschicht',
  MITTEL: 'Mittelschicht',
  SPAET: 'Spätschicht',
  TEILZEIT: 'Teilzeit',
  NICHT_GEPLANT: 'Nicht_geplant',
} as const;

// Sales Categories
export const SALES_CATEGORIES = {
  FREENET: 'freenet',
  KLARMOBIL: 'klarmobil',
} as const;

// Vacation Status
export const VACATION_STATUS = {
  REQUESTED: 'requested',
  APPROVED: 'approved',
  REJECTED: 'rejected',
} as const;

// Notification Types
export const NOTIFICATION_TYPES = {
  VACATION_APPROVED: 'vacation_approved',
  VACATION_REJECTED: 'vacation_rejected',
  WORKING_HOURS_UPDATED: 'working_hours_updated',
  SALES_ADDED: 'sales_added',
} as const;

// Bonus Rates (based on NCR)
export const BONUS_RATES = {
  HIGH: { threshold: 35, rate: 2.50 },
  MEDIUM: { threshold: 30, rate: 1.25 },
  LOW: { threshold: 0, rate: 0.50 },
} as const;

// Date Formats
export const DATE_FORMATS = {
  DISPLAY: 'dd.MM.yyyy',
  DISPLAY_WITH_TIME: 'dd.MM.yyyy HH:mm',
  ISO: 'yyyy-MM-dd',
  TIME: 'HH:mm',
} as const;

// Default Values
export const DEFAULTS = {
  VACATION_DAYS: 20,
  WORK_HOURS_PER_DAY: 8,
  VACATION_ACCRUAL_PER_MONTH: 1.66,
  SMALL_PAUSE_MAX_MINUTES: 30,
  LARGE_PAUSE_MINUTES: 30,
} as const;

// Responsive Breakpoints (matching Tailwind)
export const BREAKPOINTS = {
  SM: 640,
  MD: 768,
  LG: 1024,
  XL: 1280,
  '2XL': 1536,
} as const;

// Query Keys for React Query
export const QUERY_KEYS = {
  USERS: 'users',
  WORK_SESSIONS: 'work_sessions',
  SALES: 'sales',
  VACATIONS: 'vacations',
  WORKING_HOURS: 'working_hours',
  WEEKLY_SCHEDULES: 'weekly_schedules',
  PROJECTS: 'projects',
  NOTIFICATIONS: 'notifications',
  CURRENT_SESSION: 'current_session',
  TEAM_AGENTS: 'team_agents',
} as const;