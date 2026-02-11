import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserCheck, Coffee, Clock, UserX, Activity } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { LiveStatusTimeline } from "@/components/wmf/LiveStatusTimeline";

interface AgentStatus {
  agent_id: string;
  agent_name: string;
  status: string;
  start_time?: string;
  end_time?: string;
  pause_small_start?: string;
  pause_small_end?: string;
  pause_large_start?: string;
  pause_large_end?: string;
  current_pause_start?: string;
  net_hours?: number;
  planned_hours?: number;
  is_sick?: boolean;
  sick_reason?: string;
}

export default function TeamleaderLiveStatus() {
  const [agents, setAgents] = useState<AgentStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(new Date());

  useEffect(() => {
    fetchData();
    
    // Real-time subscription with date filter
    const today = new Date().toISOString().split('T')[0];
    const channel = supabase
      .channel(`work-sessions-teamleader-${today}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'work_sessions',
          filter: `date=eq.${today}`
        },
        () => {
          fetchData();
        }
      )
      .subscribe();
    
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get teamleader's ID
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!userData) return;

      // Get projects where user is teamleader
      const { data: projects } = await supabase
        .from('project_teamleaders')
        .select('project_id')
        .eq('teamleader_id', userData.id);

      if (!projects || projects.length === 0) return;

      const projectIds = projects.map(p => p.project_id);

      // Get all agents from these projects
      const { data: projectAgents } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          project_id,
          users!inner (
            id,
            name
          )
        `)
        .in('project_id', projectIds);

      const today = new Date().toISOString().split('T')[0];

      // Fetch sick days
      const { data: sickDaysData } = await supabase
        .from('sick_days')
        .select('*')
        .eq('date', today);

      const sickDaysMap = new Map(
        (sickDaysData || []).map(sd => [sd.agent_id, sd])
      );

      // Fetch work sessions
      const agentStatuses = await Promise.all(
        (projectAgents || []).map(async (pa) => {
          const agentId = (pa.users as any).id;
          const agentName = (pa.users as any).name;

          const { data: sessions } = await supabase
            .from('work_sessions')
            .select('*')
            .eq('agent_id', agentId)
            .eq('project_id', pa.project_id)
            .eq('date', today)
            .order('created_at', { ascending: false })
            .limit(1);

          const session = sessions?.[0];
          const sickDay = sickDaysMap.get(agentId);

          return {
            agent_id: agentId,
            agent_name: agentName,
            status: session?.status || 'logged_out',
            start_time: session?.start_time,
            end_time: session?.end_time,
            small_pauses: session?.small_pauses || [],
            large_pauses: session?.large_pauses || [],
            current_pause_start: session?.current_pause_start,
            net_hours: session?.net_hours || 0,
            planned_hours: session?.planned_hours || 8,
            is_sick: !!sickDay,
            sick_reason: sickDay?.reason
          };
        })
      );

      setAgents(agentStatuses);
      setLastUpdate(new Date());
      setLoading(false);
    } catch (error) {
      console.error('Error fetching live status:', error);
      setLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'working':
      case 'logged_in':
        return <UserCheck className="h-4 w-4" />;
      case 'pause_small':
      case 'paused_small':
      case 'pause_large':
      case 'paused_large':
        return <Coffee className="h-4 w-4" />;
      case 'logged_out':
      default:
        return <UserX className="h-4 w-4" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'working':
      case 'logged_in':
        return "bg-green-100 text-green-800 border-green-200";
      case 'pause_small':
      case 'paused_small':
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case 'pause_large':
      case 'paused_large':
        return "bg-orange-100 text-orange-800 border-orange-200";
      case 'logged_out':
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'working':
        return 'Produktiv';
      case 'logged_in':
        return 'Eingeloggt';
      case 'pause_small':
      case 'paused_small':
        return 'Pause Klein';
      case 'pause_large':
      case 'paused_large':
        return 'Pause Groß';
      case 'logged_out':
      default:
        return 'Offline';
    }
  };

  const getProductiveTime = (agent: AgentStatus) => {
    if (!agent.start_time) return '-';
    
    if (agent.end_time && agent.net_hours) {
      const hours = Math.floor(agent.net_hours);
      const minutes = Math.round((agent.net_hours - hours) * 60);
      return `${hours}:${minutes.toString().padStart(2, '0')}h`;
    }
    
    const start = new Date(agent.start_time);
    const now = new Date();
    let totalMinutes = Math.floor((now.getTime() - start.getTime()) / 1000 / 60);
    
    if (agent.current_pause_start) {
      const pauseStart = new Date(agent.current_pause_start);
      totalMinutes -= Math.floor((now.getTime() - pauseStart.getTime()) / 1000 / 60);
    }
    
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours}:${minutes.toString().padStart(2, '0')}h` : `${minutes} min`;
  };

  const activeCount = agents.filter(a => a.status === 'working' || a.status === 'logged_in').length;
  const pausedCount = agents.filter(a => a.status === 'pause_small' || a.status === 'paused_small' || a.status === 'pause_large' || a.status === 'paused_large').length;
  const offlineCount = agents.filter(a => a.status === 'logged_out').length;
  const sickCount = agents.filter(a => a.is_sick).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Team Live Status</h2>
          <p className="text-muted-foreground">Echtzeit-Übersicht deines Teams</p>
        </div>
        <div className="text-right text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            Aktualisiert: {format(lastUpdate, 'HH:mm:ss')}
          </div>
          <div className="text-xs mt-1 flex items-center gap-1">
            <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></div>
            Live Updates aktiviert
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className="bg-green-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-green-600" />
              Produktiv
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">{activeCount}</div>
          </CardContent>
        </Card>

        <Card className="bg-yellow-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Coffee className="h-4 w-4 text-yellow-600" />
              In Pause
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-700">{pausedCount}</div>
          </CardContent>
        </Card>

        <Card className="bg-gray-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <UserX className="h-4 w-4 text-gray-600" />
              Offline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-gray-700">{offlineCount}</div>
          </CardContent>
        </Card>

        <Card className="bg-red-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Activity className="h-4 w-4 text-red-600" />
              Krank gemeldet
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">{sickCount}</div>
          </CardContent>
        </Card>
      </div>

      {/* Agent Status Table */}
      <Card>
        <CardHeader>
          <CardTitle>Agenten-Status</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-4 font-medium">Agent</th>
                  <th className="text-left p-4 font-medium">Status</th>
                  <th className="text-left p-4 font-medium">Produktivzeit</th>
                  <th className="text-left p-4 font-medium">Geplant</th>
                  <th className="text-right p-4 font-medium">Timeline</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((agent) => (
                  <tr key={agent.agent_id} className="border-b hover:bg-muted/50">
                    <td className="p-4">
                      <div className="font-medium">{agent.agent_name}</div>
                      {agent.is_sick && (
                        <Badge variant="destructive" className="mt-1">
                          Krank {agent.sick_reason && `- ${agent.sick_reason}`}
                        </Badge>
                      )}
                    </td>
                    <td className="p-4">
                      <Badge className={`${getStatusColor(agent.status)} border`}>
                        {getStatusIcon(agent.status)}
                        <span className="ml-2">{getStatusText(agent.status)}</span>
                      </Badge>
                    </td>
                    <td className="p-4 font-mono">{getProductiveTime(agent)}</td>
                    <td className="p-4 font-mono">{agent.planned_hours}h</td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
                        {agent.start_time && (
                          <span>Start: {format(new Date(agent.start_time), 'HH:mm')}</span>
                        )}
                        {agent.end_time && (
                          <span>Ende: {format(new Date(agent.end_time), 'HH:mm')}</span>
                        )}
                        {agent.current_pause_start && (
                          <Badge variant="outline" className="text-xs">
                            In Pause seit {format(new Date(agent.current_pause_start), 'HH:mm')}
                          </Badge>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}