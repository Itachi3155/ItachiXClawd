// Type definitions for agent work data components

export interface WorkSessionData {
  id: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  planned_hours: number;
  net_hours: number;
  gross_hours: number;
  productive_hours?: number;
  delta_hours: number;
  pause_small_total_minutes?: number;
  pause_large_total_minutes?: number;
  status: 'logged_in' | 'logged_out' | 'finished' | 'absent' | 'sick' | 'vacation' | 'paused_small' | 'paused_large' | string;
  shift_type?: string;
  is_sick?: boolean;
  is_vacation?: boolean;
}

export interface AgentWorkStats {
  total_planned: number;
  total_actual: number;
  total_delta: number;
  sick_days_count: number;
  vacation_days_count: number;
  overtime_days: Array<{ date: string; delta: number }>;
  undertime_days: Array<{ date: string; delta: number }>;
  avg_planned_per_day: number;
  avg_actual_per_day: number;
  fulfillment_rate: number;
}

export interface MonthlyContractData {
  monthly_contract_hours: number;
  total_net_hours: number;
  sick_days_count: number;
  vacation_days_count: number;
  adjusted_contract_hours: number;
  delta_hours: number;
  fulfillment_percent: number;
  working_days_count: number;
  avg_hours_per_day: number;
}

export interface AgentWorkDataResult {
  workSessions: WorkSessionData[];
  stats: AgentWorkStats;
  monthlyContractData: MonthlyContractData | null;
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export interface DateRange {
  start: Date;
  end: Date;
}
