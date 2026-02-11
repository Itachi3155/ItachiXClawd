import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock, Users, Pause, Activity, AlertCircle, Calendar, AlertTriangle } from "lucide-react";
import { LiveStatusTimeline } from "@/components/wmf/LiveStatusTimeline";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { timeTrackingService, WMFLiveStatusEntry, OvertimeAlert } from "@/services/timeTrackingService";
import { LivePauseIndicator } from "@/components/wmf/LivePauseIndicator";
import { format } from "date-fns";
import { SHIFT_COLORS, SHIFT_LABELS } from '@/lib/constants/shiftColors';

interface Project {
  id: string;
  name: string;
  description?: string;
}

const STATUS_COLORS = {
  working: 'bg-green-500/10 text-green-600 border-green-500/20',
  logged_in: 'bg-green-500/10 text-green-600 border-green-500/20',
  pause_small: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  paused_small: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  pause_large: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
  paused_large: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
  logged_out: 'bg-gray-500/10 text-gray-600 border-gray-500/20',
  sick: 'bg-red-500/10 text-red-600 border-red-500/20',
} as const;


export default function LiveStatus() {
  const { projectId } = useParams();
  const [project, setProject] = useState<Project | null>(null);
  const [agents, setAgents] = useState<WMFLiveStatusEntry[]>([]);
  const [overtimeAlerts, setOvertimeAlerts] = useState<OvertimeAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  useEffect(() => {
    if (projectId) {
      fetchData();
      
      const dateStr = selectedDate.toISOString().split('T')[0];
      const channel = supabase
        .channel('work_sessions_changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'work_sessions',
            filter: `date=eq.${dateStr}`
          },
          () => {
            fetchData(false);
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [projectId, selectedDate]);

  const fetchData = async (showLoading = true) => {
    if (!projectId) return;
    
    if (showLoading) setLoading(true);
    try {
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('id, name, description')
        .eq('id', projectId)
        .single();

      if (projectError) throw projectError;
      setProject(projectData);

      // Agenten werden bereits in der Datenbank nach Schichttyp und Name sortiert
      const liveStatusData = await timeTrackingService.getWMFLiveStatus(projectId, selectedDate);
      setAgents(liveStatusData);

      // Hole Überstunden-Alerts (nur für heutigen Tag)
      if (selectedDate.toDateString() === new Date().toDateString()) {
        const alerts = await timeTrackingService.getOvertimeAlerts(projectId, selectedDate);
        setOvertimeAlerts(alerts);
      } else {
        setOvertimeAlerts([]);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    if (status === 'working' || status === 'logged_in') return <Activity className="h-4 w-4" />;
    if (status.includes('pause')) return <Pause className="h-4 w-4" />;
    return <Clock className="h-4 w-4" />;
  };

  const getStatusBadge = (status: string, isSick: boolean) => {
    if (isSick) {
      return (
        <Badge variant="outline" className={STATUS_COLORS.sick}>
          <AlertCircle className="h-3 w-3 mr-1" />
          Krank
        </Badge>
      );
    }

    const statusKey = status as keyof typeof STATUS_COLORS;
    const colorClass = STATUS_COLORS[statusKey] || STATUS_COLORS.logged_out;

    let text = status;
    if (status === 'working' || status === 'logged_in') text = 'Aktiv';
    if (status === 'paused_small' || status === 'pause_small') text = 'Kleine Pause';
    if (status === 'paused_large' || status === 'pause_large') text = 'Große Pause';
    if (status === 'logged_out') text = 'Offline';

    return (
      <Badge variant="outline" className={colorClass}>
        {getStatusIcon(status)}
        <span className="ml-1">{text}</span>
      </Badge>
    );
  };

  const activeCount = agents.filter(a => !a.is_sick && (a.status === 'working' || a.status === 'logged_in')).length;
  const pausedSmallCount = agents.filter(a => !a.is_sick && (a.status === 'paused_small' || a.status === 'pause_small')).length;
  const pausedLargeCount = agents.filter(a => !a.is_sick && (a.status === 'paused_large' || a.status === 'pause_large')).length;
  const sickCount = agents.filter(a => a.is_sick).length;
  const offlineCount = agents.filter(a => !a.is_sick && a.status === 'logged_out').length;

  const getTimeSince = (startTime: string | null, endTime?: string | null) => {
    if (!startTime) return '-';
    const start = new Date(startTime);
    const end = endTime ? new Date(endTime) : new Date();
    const totalSeconds = Math.floor((end.getTime() - start.getTime()) / 1000);
    
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const formatTimeWithSeconds = (timestamp: string | null) => {
    if (!timestamp) return '-';
    return format(new Date(timestamp), 'HH:mm:ss');
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Live Status</h1>
          <p className="text-muted-foreground mt-2">{project?.name}</p>
        </div>
        <div className="flex items-center gap-4">
          <input
            type="date"
            value={selectedDate.toISOString().split('T')[0]}
            onChange={(e) => setSelectedDate(new Date(e.target.value))}
            className="px-3 py-2 border rounded-md"
          />
        </div>
      </div>

      {/* Überstunden-Alerts */}
      {overtimeAlerts.length > 0 && (
        <Card className="border-orange-500/50 bg-orange-500/5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-600" />
              <CardTitle>Agenten mit Überstunden</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {overtimeAlerts.map(alert => (
              <div key={alert.agent_id} className="flex justify-between items-center p-3 bg-background rounded-lg">
                <div>
                  <p className="font-medium">{alert.agent_name}</p>
                  <p className="text-sm text-muted-foreground">
                    Arbeitet seit {alert.hours_worked.toFixed(1)}h (geplant: {alert.planned_hours}h)
                  </p>
                </div>
                <Badge variant={
                  alert.status === 'auto_logout_soon' ? 'destructive' : 
                  alert.status === 'critical' ? 'destructive' : 
                  'default'
                } className={
                  alert.status === 'warning' ? 'bg-orange-500/10 text-orange-600 border-orange-500/20' : ''
                }>
                  {alert.status === 'auto_logout_soon' ? 'Auto-Logout < 30 Min' : 
                   alert.status === 'critical' ? 'Kritisch' : 
                   `+${alert.overtime_hours.toFixed(1)}h`}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card className="p-4 bg-green-500/5 border-green-500/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Aktiv</p>
              <p className="text-2xl font-bold text-green-600">{activeCount}</p>
            </div>
            <Activity className="h-8 w-8 text-green-500" />
          </div>
        </Card>

        <Card className="p-4 bg-yellow-500/5 border-yellow-500/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-yellow-600">Kleine Pause</p>
              <p className="text-2xl font-bold text-yellow-600">{pausedSmallCount}</p>
            </div>
            <Pause className="h-8 w-8 text-yellow-500" />
          </div>
        </Card>

        <Card className="p-4 bg-orange-500/5 border-orange-500/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-orange-600">Große Pause</p>
              <p className="text-2xl font-bold text-orange-600">{pausedLargeCount}</p>
            </div>
            <Pause className="h-8 w-8 text-orange-500" />
          </div>
        </Card>

        <Card className="p-4 bg-red-500/5 border-red-500/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-red-600">Krank</p>
              <p className="text-2xl font-bold text-red-600">{sickCount}</p>
            </div>
            <AlertCircle className="h-8 w-8 text-red-500" />
          </div>
        </Card>

        <Card className="p-4 bg-gray-500/5 border-gray-500/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Offline</p>
              <p className="text-2xl font-bold text-gray-600">{offlineCount}</p>
            </div>
            <Clock className="h-8 w-8 text-gray-500" />
          </div>
        </Card>
      </div>

      {/* Timeline */}
      <LiveStatusTimeline projectId={projectId!} />

      {/* Agents Table */}
      <Card>
        <div className="p-6">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Users className="h-5 w-5" />
            Agenten ({agents.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Agent</th>
                  <th className="text-left p-3 font-medium">Schicht</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Start</th>
                  <th className="text-left p-3 font-medium">Laufzeit</th>
                  <th className="text-left p-3 font-medium">Kleine Pause</th>
                  <th className="text-left p-3 font-medium">Große Pause</th>
                  <th className="text-right p-3 font-medium">Geplant / Netto / Delta</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((agent) => (
                  <tr key={agent.agent_id} className="border-b hover:bg-muted/50">
                    <td className="p-3">
                      <div className="font-medium">{agent.agent_name}</div>
                    </td>
                    <td className="p-3 text-sm">
                      {agent.shift_type !== 'Nicht_geplant' ? (
                        <Badge 
                          variant="outline" 
                          className={SHIFT_COLORS[agent.shift_type as keyof typeof SHIFT_COLORS] || SHIFT_COLORS.Nicht_geplant}
                        >
                          {SHIFT_LABELS[agent.shift_type as keyof typeof SHIFT_LABELS] || agent.shift_type}
                          {agent.shift_start && agent.shift_end && (
                            <span className="ml-1 tabular-nums">
                              {agent.shift_start.slice(0, 5)}-{agent.shift_end.slice(0, 5)}
                            </span>
                          )}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className={SHIFT_COLORS.Nicht_geplant}>
                          Nicht geplant
                        </Badge>
                      )}
                    </td>
                    <td className="p-3">
                      {getStatusBadge(agent.status, agent.is_sick)}
                    </td>
                    <td className="p-3 text-sm tabular-nums">
                      {agent.start_time ? formatTimeWithSeconds(agent.start_time) : '-'}
                    </td>
                    <td className="p-3 text-sm tabular-nums">
                      {agent.start_time && !agent.end_time ? (
                        <span className="font-semibold">
                          {getTimeSince(agent.start_time)}
                        </span>
                      ) : agent.end_time ? (
                        <span>
                          {getTimeSince(agent.start_time!, agent.end_time)}
                        </span>
                      ) : '-'}
                    </td>
                    <td className="p-3 text-sm">
                      {agent.small_pauses && agent.small_pauses.length > 0 ? (
                        <LivePauseIndicator pauses={agent.small_pauses} type="small" />
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-3 text-sm">
                      {agent.large_pauses && agent.large_pauses.length > 0 ? (
                        <LivePauseIndicator pauses={agent.large_pauses} type="large" />
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="p-3 text-sm text-right tabular-nums">
                      {agent.start_time ? (
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="text-xs text-muted-foreground">
                            {agent.planned_hours.toFixed(1)}h geplant
                          </span>
                          <span className="font-semibold">
                            {agent.net_hours.toFixed(1)}h netto
                          </span>
                          <span className={`text-xs font-semibold ${
                            agent.delta_hours >= 0 ? 'text-green-600' : 'text-red-600'
                          }`}>
                            {agent.delta_hours >= 0 ? '+' : ''}{agent.delta_hours.toFixed(1)}h
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  );
}
