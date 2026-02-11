import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock, Users, Pause, Activity, AlertCircle, AlertTriangle } from "lucide-react";
import { LiveStatusTimeline } from "@/components/wmf/LiveStatusTimeline";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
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


export default function TeamleaderLiveStatus() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [agents, setAgents] = useState<WMFLiveStatusEntry[]>([]);
  const [overtimeAlerts, setOvertimeAlerts] = useState<OvertimeAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  useEffect(() => {
    // Fetch the teamleader's first project
    const fetchProjectId = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data: userData } = await supabase
          .from('users')
          .select('id')
          .eq('auth_user_id', user.id)
          .single();

        if (!userData) return;

        const { data: projectData } = await supabase
          .from('project_teamleaders')
          .select('project_id')
          .eq('teamleader_id', userData.id)
          .single();

        if (projectData) {
          setProjectId(projectData.project_id);
        }
      } catch (error) {
        console.error('Error fetching project ID:', error);
      }
    };

    fetchProjectId();
  }, []);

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

  if (!projectId) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-muted-foreground">Kein Projekt zugewiesen</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <AgentPageHeader
        title="Live Status"
        subtitle={project?.name || 'Projekt laden...'}
        icon={Activity}
      >
        <input
          type="date"
          value={selectedDate.toISOString().split('T')[0]}
          onChange={(e) => setSelectedDate(new Date(e.target.value))}
          className="px-3 py-2 border rounded-md bg-white/20 border-white/30 text-white"
        />
      </AgentPageHeader>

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
      <LiveStatusTimeline projectId={projectId} />
    </div>
  );
}
