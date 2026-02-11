export interface HourlyDistribution {
  hour: string;           // "08:00"
  hourLabel?: string;     // "08-09"
  agents_working: number; // 13
  total_agents: number;   // 24
  distribution: number;   // 54.2
  required_agents?: number;        // Soll-Wert aus Peak-Zeit
  coverage_percent?: number;       // Ist/Soll in Prozent
  status: 'balanced' | 'high' | 'low';
}

export interface WeeklyDistributionCell {
  day: string;            // "Mo", "Di", ...
  dayIndex: number;       // 0-6
  hour: string;           // "08:30" (30-minute precision)
  agents_working: number; // 13
  total_agents: number;   // 24
  distribution: number;   // 54.2
  required_agents?: number;        // Soll-Wert aus Peak-Zeit
  coverage_percent?: number;       // Ist/Soll in Prozent
  status: 'balanced' | 'high' | 'low';
  date: Date;
}

export interface DistributionStats {
  total_agents: number;
  time_range: { min: string; max: string };
  peak_hour: string;
  lowest_hour: string;
  average_distribution: number;
}
