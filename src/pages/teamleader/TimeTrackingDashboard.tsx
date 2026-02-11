import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import TeamPlanVsActualDashboard from "@/components/time-tracking/TeamPlanVsActualDashboard";
import TeamWorkStatusDashboard from "@/components/time-tracking/TeamWorkStatusDashboard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { LiveStatusTimeline } from "@/components/wmf/LiveStatusTimeline";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserCheck, Coffee, UserX, Activity, Clock, AlertCircle, Users, Pause, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { timeTrackingService, WMFLiveStatusEntry } from "@/services/timeTrackingService";
import { LivePauseIndicator } from "@/components/wmf/LivePauseIndicator";
import { SHIFT_COLORS, SHIFT_LABELS } from '@/lib/constants/shiftColors';
import { TeamSessionsTable } from "@/components/time-tracking/TeamSessionsTable";

const SUMMARY_CARD_COLORS = {
  active: {
    bg: 'bg-green-500/5',
    border: 'border-green-500/20',
    text: 'text-green-600',
    icon: 'text-green-500'
  },
  pause_small: {
    bg: 'bg-yellow-500/5',
    border: 'border-yellow-500/20',
    text: 'text-yellow-600',
    icon: 'text-yellow-500'
  },
  pause_large: {
    bg: 'bg-orange-500/5',
    border: 'border-orange-500/20',
    text: 'text-orange-600',
    icon: 'text-orange-500'
  },
  offline: {
    bg: 'bg-gray-500/5',
    border: 'border-gray-500/20',
    text: 'text-gray-600',
    icon: 'text-gray-500'
  },
  sick: {
    bg: 'bg-red-500/5',
    border: 'border-red-500/20',
    text: 'text-red-600',
    icon: 'text-red-500'
  }
};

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

// Shift priority for sorting
const SHIFT_PRIORITY: Record<string, number> = {
  'Frühschicht': 1,
  'Frühschicht_2': 1,
  'Frühschicht_Samstag': 1,
  'Mittelschicht': 2,
  'Mittelschicht_2': 2,
  'Spätschicht': 3,
  'Spätschicht_2': 3,
  'Spätschicht_Samstag': 3,
  'Teilzeit': 4,
  'Teilzeit_4h': 4,
  'Teilzeit_6h': 4,
  'Nachtschicht': 5,
  'Wochenende': 6,
  'Wochenende_Früh': 6,
  'Wochenende_Spät': 6,
  'Frei': 99,
  'Nicht_geplant': 99,
};

export default function TimeTrackingDashboard() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [agents, setAgents] = useState<WMFLiveStatusEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  useEffect(() => {
    fetchData();
    
    const dateStr = selectedDate.toISOString().split('T')[0];
    const channel = supabase
      .channel('work_sessions_teamleader')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'work_sessions',
          filter: `date=eq.${dateStr}`
        },
        () => fetchData(false)
      )
      .subscribe();
    
    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedDate]);

  const fetchData = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (authUser) {
        const { data: userData } = await supabase.from('users').select('id').eq('auth_user_id', authUser.id).single();
        if (userData) {
          const { data: projects } = await supabase.from('project_teamleaders').select('project_id').eq('teamleader_id', userData.id);
          if (projects && projects.length > 0) {
            const projId = projects[0].project_id;
            setProjectId(projId);
            
            // Use teamleader-specific RPC instead of WMF
            const dateStr = selectedDate.toISOString().split('T')[0];
            const { data: liveData, error } = await supabase.rpc('get_teamleader_live_status', {
              p_date: dateStr
            });
            
            if (error) {
              console.error('Error fetching teamleader live status:', error);
              setAgents([]);
            } else {
              // Map the teamleader live status data to WMFLiveStatusEntry format
              const mappedData: WMFLiveStatusEntry[] = (liveData || []).map((item: any) => ({
                agent_id: item.agent_id,
                agent_name: item.agent_name,
                shift_type: item.shift_type || 'Nicht_geplant',
                shift_start: item.shift_start,
                shift_end: item.shift_end,
                planned_hours: item.planned_hours || 0,
                session_id: null,
                status: item.status || 'logged_out',
                start_time: item.start_time,
                end_time: item.end_time || null,
                gross_hours: item.gross_hours || 0,
                net_hours: item.net_hours || 0,
                delta_hours: item.delta_hours || 0,
                is_sick: item.is_sick || false,
                small_pauses: [],
                large_pauses: [],
                pause_small_total_minutes: item.pause_small_total_minutes || 0,
                pause_large_total_minutes: item.pause_large_total_minutes || 0,
                current_pause_start: item.current_pause_start
              }));
              
              // Sortierung nach Schicht-Prioritaet, dann nach Name
              const sortedData = mappedData.sort((a, b) => {
                const shiftA = SHIFT_PRIORITY[a.shift_type] || 999;
                const shiftB = SHIFT_PRIORITY[b.shift_type] || 999;
                
                if (shiftA !== shiftB) {
                  return shiftA - shiftB;
                }
                
                return a.agent_name.localeCompare(b.agent_name, 'de');
              });
              
              setAgents(sortedData);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error fetching live status:', error);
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

  const activeCount = agents.filter(a => !a.is_sick && (a.status === 'working' || a.status === 'logged_in')).length;
  const pauseSmallCount = agents.filter(a => !a.is_sick && (a.status === 'paused_small' || a.status === 'pause_small')).length;
  const pauseLargeCount = agents.filter(a => !a.is_sick && (a.status === 'paused_large' || a.status === 'pause_large')).length;
  const sickCount = agents.filter(a => a.is_sick).length;
  const offlineCount = agents.filter(a => !a.is_sick && a.status === 'logged_out').length;

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          title="Zeiterfassung"
          subtitle="Live-Status und Auswertungen deines Teams"
          icon={Clock}
        />

        <Tabs defaultValue="live" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="live">Live Status</TabsTrigger>
            <TabsTrigger value="daily-status">Tages-Übersicht</TabsTrigger>
            <TabsTrigger value="plan-vs-actual">Plan vs. Ist</TabsTrigger>
          </TabsList>
          <TabsContent value="live" className="mt-6">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">Team Live Status</h2>
                  <p className="text-muted-foreground">Echtzeit-Übersicht deines Teams</p>
                </div>
                <div className="flex items-center gap-4">
                  <input
                    type="date"
                    value={selectedDate.toISOString().split('T')[0]}
                    onChange={(e) => setSelectedDate(new Date(e.target.value))}
                    className="px-3 py-2 border rounded-md"
                  />
                  <div className="text-sm text-muted-foreground flex items-center gap-1">
                    <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></div>
                    Live Updates
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                <Card className={`${SUMMARY_CARD_COLORS.active.bg} ${SUMMARY_CARD_COLORS.active.border}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <UserCheck className={`h-4 w-4 ${SUMMARY_CARD_COLORS.active.icon}`} />
                      Produktiv
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold ${SUMMARY_CARD_COLORS.active.text}`}>{activeCount}</div>
                  </CardContent>
                </Card>

                <Card className={`${SUMMARY_CARD_COLORS.pause_small.bg} ${SUMMARY_CARD_COLORS.pause_small.border}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <Coffee className={`h-4 w-4 ${SUMMARY_CARD_COLORS.pause_small.icon}`} />
                      Pause Klein
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold ${SUMMARY_CARD_COLORS.pause_small.text}`}>{pauseSmallCount}</div>
                  </CardContent>
                </Card>

                <Card className={`${SUMMARY_CARD_COLORS.pause_large.bg} ${SUMMARY_CARD_COLORS.pause_large.border}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <Coffee className={`h-4 w-4 ${SUMMARY_CARD_COLORS.pause_large.icon}`} />
                      Pause Groß
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold ${SUMMARY_CARD_COLORS.pause_large.text}`}>{pauseLargeCount}</div>
                  </CardContent>
                </Card>

                <Card className={`${SUMMARY_CARD_COLORS.offline.bg} ${SUMMARY_CARD_COLORS.offline.border}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <UserX className={`h-4 w-4 ${SUMMARY_CARD_COLORS.offline.icon}`} />
                      Offline
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold ${SUMMARY_CARD_COLORS.offline.text}`}>{offlineCount}</div>
                  </CardContent>
                </Card>

                <Card className={`${SUMMARY_CARD_COLORS.sick.bg} ${SUMMARY_CARD_COLORS.sick.border}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <AlertCircle className={`h-4 w-4 ${SUMMARY_CARD_COLORS.sick.icon}`} />
                      Krank gemeldet
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold ${SUMMARY_CARD_COLORS.sick.text}`}>{sickCount}</div>
                  </CardContent>
                </Card>
              </div>

              {projectId && <LiveStatusTimeline projectId={projectId} />}
            </div>
          </TabsContent>
          <TabsContent value="daily-status" className="mt-6">
            <TeamWorkStatusDashboard userRole="teamleader" />
          </TabsContent>
          <TabsContent value="plan-vs-actual" className="mt-6">
            <TeamPlanVsActualDashboard />
          </TabsContent>
        </Tabs>
      </div>

    </DashboardLayout>
  );
}
