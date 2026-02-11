import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { WorkSessionData, Anomaly, OverviewStats, PlannedShift, detectAnomalies, calculateOverviewStats } from "./types";
import AnomalyQueue from "./AnomalyQueue";

interface OverviewTabProps {
  sessions: WorkSessionData[];
  plannedShifts?: PlannedShift[];
  projectName?: string;
  loading?: boolean;
  onApplySuggestion: (anomaly: Anomaly) => Promise<void>;
  onViewDetails: (anomaly: Anomaly) => void;
  onCreateSession?: (anomaly: Anomaly) => void;
  onMarkAbsent?: (anomaly: Anomaly) => void;
  onRefresh: () => void;
}

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  trend?: 'positive' | 'negative' | 'neutral';
  highlight?: boolean;
}

function StatCard({ title, value, subtitle, icon, trend, highlight }: StatCardProps) {
  return (
    <Card className={cn(highlight && "border-primary/50 bg-primary/5")}>
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            {subtitle && (
              <p className={cn(
                "text-sm mt-1",
                trend === 'positive' && "text-primary",
                trend === 'negative' && "text-destructive",
                trend === 'neutral' && "text-muted-foreground"
              )}>
                {subtitle}
              </p>
            )}
          </div>
          <div className={cn(
            "p-3 rounded-full",
            highlight ? "bg-primary/20" : "bg-muted"
          )}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function OverviewTab({
  sessions,
  plannedShifts,
  projectName,
  loading,
  onApplySuggestion,
  onViewDetails,
  onCreateSession,
  onMarkAbsent,
  onRefresh,
}: OverviewTabProps) {
  const anomalies = detectAnomalies(sessions, plannedShifts, projectName);
  const stats = calculateOverviewStats(sessions, anomalies);

  const formatHours = (hours: number): string => {
    const sign = hours >= 0 ? '+' : '';
    return `${sign}${hours.toFixed(1)}h`;
  };

  return (
    <div className="space-y-6">
      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        <StatCard
          title="Anomalien"
          value={stats.anomalyCount}
          subtitle={stats.criticalAnomalyCount > 0 
            ? `${stats.criticalAnomalyCount} kritisch` 
            : 'Keine kritischen'
          }
          trend={stats.criticalAnomalyCount > 0 ? 'negative' : 'neutral'}
          icon={<AlertTriangle className={cn(
            "h-5 w-5",
            stats.criticalAnomalyCount > 0 ? "text-destructive" : "text-muted-foreground"
          )} />}
          highlight={stats.criticalAnomalyCount > 0}
        />
        
        <StatCard
          title="Offene Sessions"
          value={stats.openSessionsCount}
          subtitle={stats.openSessionsCount > 0 ? 'Ohne Endzeit' : 'Alle abgeschlossen'}
          trend={stats.openSessionsCount > 0 ? 'negative' : 'neutral'}
          icon={<Timer className={cn(
            "h-5 w-5",
            stats.openSessionsCount > 0 ? "text-amber-500" : "text-muted-foreground"
          )} />}
        />
      </div>

      {/* Anomaly Queue */}
      <AnomalyQueue
        anomalies={anomalies}
        onApplySuggestion={onApplySuggestion}
        onViewDetails={onViewDetails}
        onCreateSession={onCreateSession}
        onMarkAbsent={onMarkAbsent}
        onRefresh={onRefresh}
        loading={loading}
      />
    </div>
  );
}
