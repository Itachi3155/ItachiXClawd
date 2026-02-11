import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import { de } from 'date-fns/locale';
import { Users, Clock, Download, Calendar, TrendingUp, Target, Activity, AlertCircle } from 'lucide-react';
import { toPng } from 'html-to-image';
import { toast } from 'sonner';

interface TeamWorkSummary {
  agent_id: string;
  agent_name: string;
  total_planned_hours: number;
  total_actual_hours: number;
  total_productive_hours: number;
  total_delta_hours: number;
  sessions_count: number;
  planned_work_days: number;
  sick_days: number;
  vacation_days: number;
}

export default function TeamPlanVsActualDashboard() {
  const { user } = useAuth();
  const tableRef = useRef<HTMLDivElement>(null);
  const [teamSummary, setTeamSummary] = useState<TeamWorkSummary[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('week');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchTeamSummary();
    }
  }, [user, selectedPeriod]);

  const fetchTeamSummary = async () => {
    setLoading(true);
    try {
      const now = new Date();
      let startDate, endDate;

      switch (selectedPeriod) {
        case 'week':
          startDate = startOfWeek(now, { weekStartsOn: 1 });
          endDate = endOfWeek(now, { weekStartsOn: 1 });
          break;
        case 'month':
          startDate = startOfMonth(now);
          endDate = endOfMonth(now);
          break;
        case 'lastMonth':
          const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          startDate = startOfMonth(lastMonth);
          endDate = endOfMonth(lastMonth);
          break;
        default:
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          endDate = now;
      }

      const { data, error } = await supabase.rpc('get_teamleader_plan_vs_actual', {
        p_start_date: format(startDate, 'yyyy-MM-dd'),
        p_end_date: format(endDate, 'yyyy-MM-dd')
      });

      if (error) throw error;
      
      // Map the response to ensure all fields are present
      const mappedData: TeamWorkSummary[] = (data || []).map((item: any) => ({
        agent_id: item.agent_id,
        agent_name: item.agent_name,
        total_planned_hours: Number(item.total_planned_hours) || 0,
        total_actual_hours: Number(item.total_actual_hours) || 0,
        total_productive_hours: Number(item.total_productive_hours) || 0,
        total_delta_hours: Number(item.total_delta_hours) || 0,
        sessions_count: Number(item.sessions_count) || 0,
        planned_work_days: Number(item.planned_work_days) || 0,
        sick_days: Number(item.sick_days) || 0,
        vacation_days: Number(item.vacation_days) || 0,
      }));
      
      setTeamSummary(mappedData);
    } catch (error) {
      console.error('Error fetching team summary:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatHours = (hours: number) => {
    if (!hours) return '0:00';
    const h = Math.floor(Math.abs(hours));
    const m = Math.round((Math.abs(hours) - h) * 60);
    return `${h}:${m.toString().padStart(2, '0')}`;
  };

  const getDeltaColor = (delta: number) => {
    if (delta > 0) return 'text-green-600';
    if (delta < 0) return 'text-red-600';
    return 'text-muted-foreground';
  };

  const getDeltaIcon = (delta: number) => {
    if (delta > 0) return '+';
    if (delta < 0) return '';
    return '±';
  };

  const getTeamTotals = () => {
    return teamSummary.reduce((acc, agent) => {
      acc.totalPlanned += agent.total_planned_hours;
      acc.totalActual += agent.total_actual_hours;
      acc.totalProductive += agent.total_productive_hours;
      acc.totalDelta += agent.total_delta_hours;
      acc.totalSessions += agent.sessions_count;
      acc.totalSickDays += agent.sick_days;
      acc.totalVacationDays += agent.vacation_days;
      return acc;
    }, { 
      totalPlanned: 0, 
      totalActual: 0, 
      totalProductive: 0, 
      totalDelta: 0, 
      totalSessions: 0,
      totalSickDays: 0,
      totalVacationDays: 0
    });
  };

  const getProductivityRate = (productive: number, actual: number) => {
    if (actual <= 0) return 0;
    return (productive / actual) * 100;
  };

  const handleScreenshotExport = async () => {
    if (!tableRef.current) return;
    
    try {
      const isDarkMode = document.documentElement.classList.contains('dark');
      
      const dataUrl = await toPng(tableRef.current, {
        cacheBust: true,
        backgroundColor: isDarkMode ? '#1f2937' : '#ffffff',
        pixelRatio: 2,
      });
      
      const periodLabel = selectedPeriod === 'week' 
        ? `KW${format(new Date(), 'w', { locale: de })}` 
        : selectedPeriod === 'lastMonth'
          ? format(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1), 'MMMM-yyyy', { locale: de })
          : format(new Date(), 'MMMM-yyyy', { locale: de });
      
      const link = document.createElement('a');
      link.download = `Team-Plan-vs-Ist-${periodLabel}.png`;
      link.href = dataUrl;
      link.click();
      
      toast.success('Screenshot erfolgreich exportiert');
    } catch (error) {
      console.error('Export fehlgeschlagen:', error);
      toast.error('Export fehlgeschlagen');
    }
  };

  const totals = getTeamTotals();
  const teamProductivityRate = getProductivityRate(totals.totalProductive, totals.totalActual);

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        {/* Team Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Sollstunden</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHours(totals.totalPlanned)}</div>
              <p className="text-xs text-muted-foreground">
                {selectedPeriod === 'week' ? 'Diese Woche' : selectedPeriod === 'lastMonth' ? 'Letzter Monat' : 'Dieser Monat'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Iststunden</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHours(totals.totalActual)}</div>
              <p className="text-xs text-muted-foreground">
                Bezahlte Stunden
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Produktivität</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHours(totals.totalProductive)}</div>
              <p className="text-xs text-muted-foreground">
                <span className={teamProductivityRate >= 85 ? 'text-green-600' : teamProductivityRate >= 70 ? 'text-yellow-600' : 'text-red-600'}>
                  {teamProductivityRate.toFixed(1)}% Produktivitätsrate
                </span>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Differenz</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${getDeltaColor(totals.totalDelta)}`}>
                {getDeltaIcon(totals.totalDelta)}{formatHours(Math.abs(totals.totalDelta))}
              </div>
              <p className="text-xs text-muted-foreground">
                {totals.totalDelta >= 0 ? 'Plusstunden' : 'Minusstunden'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Mitglieder</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{teamSummary.length}</div>
              <div className="flex gap-2 text-xs text-muted-foreground">
                {totals.totalSickDays > 0 && (
                  <span className="text-red-500">{totals.totalSickDays} krank</span>
                )}
                {totals.totalVacationDays > 0 && (
                  <span className="text-blue-500">{totals.totalVacationDays} Urlaub</span>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Team Plan vs Actual Table */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Team Plan vs. Ist Übersicht
              </CardTitle>
              <div className="flex items-center gap-4">
                <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Zeitraum" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="week">Diese Woche</SelectItem>
                    <SelectItem value="month">Dieser Monat</SelectItem>
                    <SelectItem value="lastMonth">Letzter Monat</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={handleScreenshotExport} className="flex items-center gap-2">
                  <Download className="h-4 w-4" />
                  Export
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div ref={tableRef} className="rounded-md border bg-background p-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Sollstunden</TableHead>
                    <TableHead>Iststunden</TableHead>
                    <TableHead>Produktiv</TableHead>
                    <TableHead>Prod.-Rate</TableHead>
                    <TableHead>Differenz</TableHead>
                    <TableHead>Erfüllungsgrad</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teamSummary.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        Keine Daten für den ausgewählten Zeitraum gefunden
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {teamSummary.map((agent) => {
                        const fulfillmentRate = agent.total_planned_hours > 0 
                          ? (agent.total_actual_hours / agent.total_planned_hours) * 100 
                          : 0;
                        const prodRate = getProductivityRate(agent.total_productive_hours, agent.total_actual_hours);
                        
                        return (
                          <TableRow key={agent.agent_id}>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                {agent.agent_name}
                                {(agent.sick_days > 0 || agent.vacation_days > 0) && (
                                  <Tooltip>
                                    <TooltipTrigger>
                                      <AlertCircle className="h-4 w-4 text-muted-foreground" />
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <div className="text-sm">
                                        <p>Arbeitstage: {agent.planned_work_days}</p>
                                        {agent.sick_days > 0 && <p className="text-red-500">Krank: {agent.sick_days} Tage</p>}
                                        {agent.vacation_days > 0 && <p className="text-blue-500">Urlaub: {agent.vacation_days} Tage</p>}
                                      </div>
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>{formatHours(agent.total_planned_hours)}</TableCell>
                            <TableCell>{formatHours(agent.total_actual_hours)}</TableCell>
                            <TableCell>{formatHours(agent.total_productive_hours)}</TableCell>
                            <TableCell>
                              <span className={`font-medium ${
                                prodRate >= 85 ? 'text-green-600' : 
                                prodRate >= 70 ? 'text-yellow-600' : 'text-red-600'
                              }`}>
                                {prodRate.toFixed(1)}%
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className={`font-medium ${getDeltaColor(agent.total_delta_hours)}`}>
                                {getDeltaIcon(agent.total_delta_hours)}{formatHours(Math.abs(agent.total_delta_hours))}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className={`text-sm font-medium ${
                                fulfillmentRate >= 100 ? 'text-green-600' : 
                                fulfillmentRate >= 90 ? 'text-yellow-600' : 'text-red-600'
                              }`}>
                                {fulfillmentRate.toFixed(1)}%
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                {agent.sick_days > 0 && (
                                  <Badge variant="destructive" className="text-xs">
                                    {agent.sick_days}K
                                  </Badge>
                                )}
                                {agent.vacation_days > 0 && (
                                  <Badge variant="secondary" className="text-xs bg-blue-100 text-blue-700">
                                    {agent.vacation_days}U
                                  </Badge>
                                )}
                                {agent.sick_days === 0 && agent.vacation_days === 0 && (
                                  <Badge 
                                    variant={fulfillmentRate >= 100 ? 'default' : fulfillmentRate >= 90 ? 'secondary' : 'destructive'}
                                    className="text-xs"
                                  >
                                    {fulfillmentRate >= 100 ? 'OK' : fulfillmentRate >= 90 ? 'Teil' : 'Unter'}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      
                      {/* Team Totals Row */}
                      <TableRow className="bg-muted/50 font-medium border-t-2">
                        <TableCell className="font-bold">TEAM GESAMT</TableCell>
                        <TableCell className="font-bold">{formatHours(totals.totalPlanned)}</TableCell>
                        <TableCell className="font-bold">{formatHours(totals.totalActual)}</TableCell>
                        <TableCell className="font-bold">{formatHours(totals.totalProductive)}</TableCell>
                        <TableCell>
                          <span className={`font-bold ${
                            teamProductivityRate >= 85 ? 'text-green-600' : 
                            teamProductivityRate >= 70 ? 'text-yellow-600' : 'text-red-600'
                          }`}>
                            {teamProductivityRate.toFixed(1)}%
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className={`font-bold ${getDeltaColor(totals.totalDelta)}`}>
                            {getDeltaIcon(totals.totalDelta)}{formatHours(Math.abs(totals.totalDelta))}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="font-bold">
                            {totals.totalPlanned > 0 ? ((totals.totalActual / totals.totalPlanned) * 100).toFixed(1) : 0}%
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1 text-xs">
                            {totals.totalSickDays > 0 && <span className="text-red-500">{totals.totalSickDays}K</span>}
                            {totals.totalVacationDays > 0 && <span className="text-blue-500">{totals.totalVacationDays}U</span>}
                          </div>
                        </TableCell>
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  );
}
