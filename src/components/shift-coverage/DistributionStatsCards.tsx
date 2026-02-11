import { HourlyDistribution } from './types';
import { Card, CardContent } from '@/components/ui/card';
import { CheckCircle, AlertTriangle, TrendingUp, BarChart3, Target } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DistributionStatsCardsProps {
  data: HourlyDistribution[];
}

export function DistributionStatsCards({ data }: DistributionStatsCardsProps) {
  const balancedCount = data.filter(h => h.status === 'balanced').length;
  const lowCount = data.filter(h => h.status === 'low').length;
  const highCount = data.filter(h => h.status === 'high').length;
  const avgDistribution = data.reduce((sum, h) => sum + h.distribution, 0) / data.length;
  
  // Calculate peak hour coverage
  const peakHours = data.filter(h => h.required_agents && h.required_agents > 0);
  const avgPeakCoverage = peakHours.length > 0
    ? Math.round(peakHours.reduce((sum, h) => sum + (h.coverage_percent || 0), 0) / peakHours.length)
    : null;

  const stats = [
    {
      title: 'Ausgeglichen',
      value: balancedCount,
      icon: CheckCircle,
      variant: 'success' as const,
      description: `${balancedCount} von ${data.length} Stunden`
    },
    {
      title: 'Unterbesetzt',
      value: lowCount,
      icon: AlertTriangle,
      variant: 'destructive' as const,
      description: `${lowCount} kritische Stunden`
    },
    {
      title: 'Überbesetzt',
      value: highCount,
      icon: TrendingUp,
      variant: 'warning' as const,
      description: `${highCount} Stunden zu viel`
    },
    {
      title: avgPeakCoverage !== null ? 'Ø Peak-Abdeckung' : 'Ø Verteilung',
      value: avgPeakCoverage !== null ? `${avgPeakCoverage}%` : `${avgDistribution.toFixed(1)}%`,
      icon: avgPeakCoverage !== null ? Target : BarChart3,
      variant: avgPeakCoverage !== null 
        ? (avgPeakCoverage >= 100 ? 'success' : avgPeakCoverage >= 85 ? 'warning' : 'destructive')
        : 'default' as const,
      description: avgPeakCoverage !== null 
        ? `${peakHours.length} Peak-Stunden im Durchschnitt`
        : 'Durchschnittliche Verteilung'
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      {stats.map((stat, index) => {
        const Icon = stat.icon;
        return (
          <Card 
            key={index}
            className={cn(
              "transition-all duration-300 hover:shadow-md",
              stat.variant === 'success' && "border-success/20 bg-success/5",
              stat.variant === 'destructive' && "border-destructive/20 bg-destructive/5",
              stat.variant === 'warning' && "border-warning/20 bg-warning/5"
            )}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-muted-foreground">
                    {stat.title}
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {stat.value}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {stat.description}
                  </p>
                </div>
                <div className={cn(
                  "p-3 rounded-lg",
                  stat.variant === 'success' && "bg-success/10 text-success",
                  stat.variant === 'destructive' && "bg-destructive/10 text-destructive",
                  stat.variant === 'warning' && "bg-warning/10 text-warning",
                  stat.variant === 'default' && "bg-primary/10 text-primary"
                )}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
