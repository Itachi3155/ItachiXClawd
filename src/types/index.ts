// Centralized type definitions
export type UserRole = 'hr' | 'teamleader' | 'agent' | 'wmf';

export interface User {
  id: string;
  auth_user_id: string;
  role: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF';
  name: string;
  email: string;
  employment_start_date?: string;
  created_at: string;
  updated_at: string;
}

export interface PauseEntry {
  start: string;
  end: string;
  duration_minutes: number;
}

export interface WorkSession {
  id: string;
  agent_id: string;
  project_id: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  // JSONB Pausen (primär)
  small_pauses: Array<{ start: string; end: string }>;
  large_pauses: Array<{ start: string; end: string }>;
  // Deprecated Felder (Rückwärtskompatibilität)
  pause_small_start?: string | null;
  pause_small_end?: string | null;
  pause_large_start?: string | null;
  pause_large_end?: string | null;
  pause_small_total_minutes?: number;
  pause_large_total_minutes?: number;
  current_pause_start?: string | null;
  // Berechnete Felder
  status: 'logged_out' | 'pause_small' | 'pause_large' | 'working' | 'finished';
  gross_hours: number;
  net_hours: number;
  productive_hours: number;
  planned_hours: number;
  delta_hours: number;
  created_at: string;
  updated_at: string;
}

export interface Sales {
  id: string;
  project_id: string;
  agent_id: string;
  teamleader_id: string;
  category: string; // This comes from database as string
  calls: number;
  sales: number;
  cancellations: number;
  conversion_rate: number;
  netto_conversion_rate: number;
  bonus_amount: number;
  date: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Vacation {
  id: string;
  agent_id: string;
  start_date: string;
  end_date: string;
  status: 'requested' | 'approved' | 'rejected';
  reason?: string;
  hr_feedback?: string;
  created_at: string;
  updated_at: string;
}

export interface WorkingHours {
  id: string;
  agent_id: string;
  plus_minus_hours: number;
  remaining_vacation_days: number;
  base_vacation_days: number;
  last_vacation_update: string;
  updated_by?: string;
  created_at: string;
  updated_at: string;
}

export interface WeeklySchedule {
  id: string;
  agent_id: string;
  week_start: string;
  shift_type: 'frueh' | 'mittel' | 'spaet' | 'teilzeit' | 'nicht_geplant';
  shift_start?: string;
  shift_end?: string;
  break_start: string;
  break_end: string;
  day_off: number;
  created_by: string;
  modified_by?: string;
  created_at: string;
  modified_at: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  agent_id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  created_by_name: string;
  created_by_role: string;
  created_at: string;
  updated_at: string;
}

// Component Props Types
export interface BaseComponentProps {
  className?: string;
  children?: React.ReactNode;
}

export interface DashboardProps extends BaseComponentProps {
  userRole: UserRole;
  user?: User;
}

export interface TimeTrackingProps extends BaseComponentProps {
  userRole: UserRole;
  agentId?: string;
}

// API Response Types
export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

// Utility Types
export type SortOrder = 'asc' | 'desc';
export type DateRange = {
  start: string;
  end: string;
};

// Form Types
export interface LoginForm {
  email: string;
  password: string;
}

export interface RegisterForm extends LoginForm {
  name: string;
  role: UserRole;
}

export interface VacationRequestForm {
  start_date: string;
  end_date: string;
  reason?: string;
}

export interface SalesEntryForm {
  agent_id: string;
  category: 'freenet' | 'klarmobil';
  calls: number;
  sales: number;
  cancellations: number;
  date: string;
}