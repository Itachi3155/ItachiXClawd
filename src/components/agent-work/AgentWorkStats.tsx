import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AgentWorkStats, MonthlyContractData } from './types';
import { Clock, TrendingUp, TrendingDown, Calendar, AlertCircle, Target } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

interface AgentWorkStatsProps {
  stats: AgentWorkStats;
  monthlyContractData?: MonthlyContractData | null;
  agentName?: string;
}

export function AgentWorkStatsDisplay({ stats, monthlyContractData, agentName }: AgentWorkStatsProps) {
  const getDeltaColor = (delta: number) => {
    if (delta > 0) return 'text-green-600 dark:text-green-400';
    if (delta < 0) return 'text-red-600 dark:text-red-400';
    return 'text-muted-foreground';
  };

  const getFulfillmentColor = (rate: number) => {
    if (rate >= 100) return 'text-green-600 dark:text-green-400';
    if (rate >= 90) return 'text-yellow-600 dark:text-yellow-400';
    return 'text-red-600 dark:text-red-400';
  };

  return (
    <div className="space-y-4">
      {agentName && (
        <div>
          <h3 className="text-lg font-semibold">{agentName}</h3>
        </div>
      )}

      {/* Monthly Contract Card */}
      {monthlyContractData && (
        <Card className="border-2 border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Target className="h-4 w-4" />
              Monatssoll (bereinigt)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-muted-foreground">Vertrag:</span>
                <span className="font-medium">{monthlyContractData.monthly_contract_hours}h</span>
              </div>
              
              <div className="flex justify-between items-center text-xs">
                <span className="text-muted-foreground">Krank:</span>
                <Badge variant="destructive" className="text-xs h-5">
                  {monthlyContractData.sick_days_count} Tage
                </Badge>
              </div>
              
              <div className="flex justify-between items-center text-xs">
                <span className="text-muted-foreground">Urlaub:</span>
                <Badge variant="secondary" className="text-xs h-5">
                  {monthlyContractData.vacation_days_count} Tage
                </Badge>
              </div>
              
              <Separator />
              
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">Soll (bereinigt):</span>
                <span className="font-semibold text-primary">
                  {monthlyContractData.adjusted_contract_hours}h
                </span>
              </div>
              
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">Ist:</span>
                <span className="font-semibold">
                  {monthlyContractData.total_net_hours.toFixed(1)}h
                </span>
              </div>
              
              <Separator />
              
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">Differenz:</span>
                <span className={`font-bold ${getDeltaColor(monthlyContractData.delta_hours)}`}>
                  {monthlyContractData.delta_hours >= 0 ? '+' : ''}
                  {monthlyContractData.delta_hours.toFixed(1)}h
                </span>
              </div>
              
              <div className="mt-2 pt-2 border-t">
                <div className="text-center">
                  <div className={`text-2xl font-bold ${getFulfillmentColor(monthlyContractData.fulfillment_percent)}`}>
                    {monthlyContractData.fulfillment_percent.toFixed(1)}%
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Monatssoll erfüllt
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Statistics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Geplante Stunden
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total_planned.toFixed(1)}h</div>
            <p className="text-xs text-muted-foreground mt-1">
              Ø {stats.avg_planned_per_day.toFixed(1)}h/Tag
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Tatsächliche Stunden
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total_actual.toFixed(1)}h</div>
            <p className="text-xs text-muted-foreground mt-1">
              Ø {stats.avg_actual_per_day.toFixed(1)}h/Tag
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              {stats.total_delta >= 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
              Differenz
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${getDeltaColor(stats.total_delta)}`}>
              {stats.total_delta >= 0 ? '+' : ''}{stats.total_delta.toFixed(1)}h
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Soll vs. Ist
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              Erfüllungsrate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${getFulfillmentColor(stats.fulfillment_rate)}`}>
              {stats.fulfillment_rate.toFixed(1)}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Zielerreichung
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Absence Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Kranktage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.sick_days_count}</div>
            <p className="text-xs text-muted-foreground mt-1">Tage im Zeitraum</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Urlaubstage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.vacation_days_count}</div>
            <p className="text-xs text-muted-foreground mt-1">Genehmigte Tage</p>
          </CardContent>
        </Card>
      </div>

      {/* Top Overtime/Undertime Days */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {stats.overtime_days.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-green-600" />
                Top Überstunden-Tage
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {stats.overtime_days.map((day, idx) => (
                  <div key={idx} className="flex justify-between items-center">
                    <span className="text-sm">{new Date(day.date).toLocaleDateString('de-DE')}</span>
                    <Badge variant="outline" className="text-green-600">
                      +{day.delta.toFixed(1)}h
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {stats.undertime_days.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-red-600" />
                Top Minderstunden-Tage
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {stats.undertime_days.map((day, idx) => (
                  <div key={idx} className="flex justify-between items-center">
                    <span className="text-sm">{new Date(day.date).toLocaleDateString('de-DE')}</span>
                    <Badge variant="outline" className="text-red-600">
                      {day.delta.toFixed(1)}h
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
