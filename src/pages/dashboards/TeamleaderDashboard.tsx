import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Users, 
  Play,
  Pause,
  Clock,
  AlertTriangle,
  Calendar,
  ClipboardList,
  MessageSquare,
  UserX,
  Thermometer,
  RefreshCw
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

interface AgentLiveStatus {
  agent_id: string;
  agent_name: string;
  status: string;
  start_time: string | null;
  current_pause_start: string | null;
  pause_small_total_minutes: number | null;
  pause_large_total_minutes: number | null;
  planned_hours: number | null;
  shift_start: string | null;
  shift_end: string | null;
  shift_type: string | null;
  is_sick: boolean;
}

interface Incident {
  id: string;
  agent_name: string;
  type: 'late' | 'missing' | 'overtime';
  message: string;
  time: string;
}

export default function TeamleaderDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [liveStatus, setLiveStatus] = useState<AgentLiveStatus[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  useEffect(() => {
    if (profile?.id) {
      fetchLiveData();
      // Reduced polling interval: 60s instead of 30s
      const interval = setInterval(fetchLiveData, 60000);
      return () => clearInterval(interval);
    }
  }, [profile]);

  const fetchLiveData = async () => {
    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      
      const { data: statusData, error } = await supabase
        .rpc('get_teamleader_live_status', { p_date: today });

      if (error) throw error;

      setLiveStatus(statusData || []);
      
      // Generate incidents based on status data
      const newIncidents: Incident[] = [];
      const now = new Date();
      
      (statusData || []).forEach((agent: AgentLiveStatus) => {
        // Check for late arrivals (shift started but no work session)
        if (agent.shift_start && agent.status === 'offline') {
          const shiftStart = new Date(`${today}T${agent.shift_start}`);
          if (now > shiftStart) {
            const minutesLate = Math.floor((now.getTime() - shiftStart.getTime()) / 60000);
            if (minutesLate > 5) {
              newIncidents.push({
                id: `late-${agent.agent_id}`,
                agent_name: agent.agent_name,
                type: 'missing',
                message: `Noch nicht eingestempelt (${minutesLate} Min. nach Schichtbeginn)`,
                time: agent.shift_start
              });
            }
          }
        }
      });
      
      setIncidents(newIncidents);
      setLastUpdate(new Date());
    } catch (error) {
      console.error('Error fetching live data:', error);
      toast({
        title: "Fehler",
        description: "Live-Daten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Calculate status counts
  const activeCount = liveStatus.filter(a => a.status === 'working').length;
  const pauseCount = liveStatus.filter(a => a.status === 'paused_small' || a.status === 'paused_large').length;
  const offlineCount = liveStatus.filter(a => a.status === 'offline' && !a.is_sick).length;
  const sickCount = liveStatus.filter(a => a.is_sick).length;

  const getStatusBadge = (agent: AgentLiveStatus) => {
    if (agent.is_sick) {
      return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20">Krank</Badge>;
    }
    switch (agent.status) {
      case 'working':
        return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">Aktiv</Badge>;
      case 'paused_small':
      case 'paused_large':
        return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20">Pause</Badge>;
      default:
        return <Badge variant="secondary">Offline</Badge>;
    }
  };

  const getProductiveTime = (agent: AgentLiveStatus) => {
    if (!agent.start_time || agent.status === 'offline') return '-';
    
    const start = new Date(agent.start_time);
    const now = new Date();
    let totalMinutes = Math.floor((now.getTime() - start.getTime()) / 60000);
    
    // Subtract pauses
    totalMinutes -= (agent.pause_small_total_minutes || 0);
    totalMinutes -= (agent.pause_large_total_minutes || 0);
    
    // If currently paused, subtract current pause time
    if (agent.current_pause_start) {
      const pauseStart = new Date(agent.current_pause_start);
      totalMinutes -= Math.floor((now.getTime() - pauseStart.getTime()) / 60000);
    }
    
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}h ${minutes}m`;
  };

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
      <div className="space-y-4 lg:space-y-6">
        {/* Header */}
        <AgentPageHeader 
          title={`Willkommen, ${profile?.name?.split(' ')[0] || 'Teamleiter'}`}
          subtitle={format(new Date(), "EEEE, d. MMMM yyyy", { locale: de })}
          icon={Users}
        >
          <div className="flex items-center gap-2 text-sm text-primary-foreground/80">
            <Clock className="h-4 w-4" />
            <span>Aktualisiert: {format(lastUpdate, 'HH:mm:ss')}</span>
            <Button 
              size="sm" 
              variant="ghost"
              className="text-primary-foreground hover:bg-white/20"
              onClick={fetchLiveData}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </AgentPageHeader>

        {/* Live Status Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
          <Card className="border-l-4 border-l-emerald-500">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Aktiv</p>
                  <p className="text-2xl font-bold text-emerald-600">{activeCount}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                  <Play className="h-5 w-5 text-emerald-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-blue-500">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Pause</p>
                  <p className="text-2xl font-bold text-blue-600">{pauseCount}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                  <Pause className="h-5 w-5 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-gray-400">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Offline</p>
                  <p className="text-2xl font-bold text-muted-foreground">{offlineCount}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                  <UserX className="h-5 w-5 text-muted-foreground" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-amber-500">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Krank</p>
                  <p className="text-2xl font-bold text-amber-600">{sickCount}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                  <Thermometer className="h-5 w-5 text-amber-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 lg:gap-6">
          {/* Left Column - 60% */}
          <div className="lg:col-span-3 space-y-4 lg:space-y-6">
            {/* Mini Live Table */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-5 w-5" />
                    Team Live-Status
                  </CardTitle>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => navigate('/teamleader-live-status')}
                  >
                    Alle anzeigen
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {liveStatus.length === 0 ? (
                  <p className="text-muted-foreground text-center py-6">
                    Keine Agenten gefunden
                  </p>
                ) : (
                  <div className="space-y-2">
                    {liveStatus.slice(0, 6).map((agent) => (
                      <div 
                        key={agent.agent_id} 
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-primary flex items-center justify-center text-white font-medium text-sm">
                            {agent.agent_name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-medium text-sm">{agent.agent_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {agent.shift_type || 'Kein Dienst'}
                              {agent.shift_start && ` | ${agent.shift_start} - ${agent.shift_end}`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium hidden sm:block">
                            {getProductiveTime(agent)}
                          </span>
                          {getStatusBadge(agent)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Today's Incidents */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                  Heutige Vorkommnisse
                </CardTitle>
              </CardHeader>
              <CardContent>
                {incidents.length === 0 ? (
                  <div className="text-center py-6">
                    <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto mb-3">
                      <Play className="h-6 w-6 text-emerald-600" />
                    </div>
                    <p className="text-muted-foreground">Keine Vorkommnisse</p>
                    <p className="text-sm text-muted-foreground">Alles lauft nach Plan</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {incidents.map((incident) => (
                      <div 
                        key={incident.id} 
                        className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/5 border border-amber-500/10"
                      >
                        <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{incident.agent_name}</p>
                          <p className="text-sm text-muted-foreground">{incident.message}</p>
                        </div>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {incident.time}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column - 40% */}
          <div className="lg:col-span-2 space-y-4 lg:space-y-6">
            {/* Quick Actions */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Schnellzugriff</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-12"
                  onClick={() => navigate('/team-overview')}
                >
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Users className="h-4 w-4 text-primary" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Team Übersicht</p>
                    <p className="text-xs text-muted-foreground">Alle Agenten verwalten</p>
                  </div>
                </Button>

                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-12"
                  onClick={() => navigate('/teamleader-time-tracking')}
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <Clock className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Zeiterfassung</p>
                    <p className="text-xs text-muted-foreground">Arbeitszeiten einsehen</p>
                  </div>
                </Button>

                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-12"
                  onClick={() => navigate('/weekly-schedule-management')}
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <Calendar className="h-4 w-4 text-blue-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Wochenplanung</p>
                    <p className="text-xs text-muted-foreground">Dienstpläne verwalten</p>
                  </div>
                </Button>

                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-12"
                  onClick={() => navigate('/agent-messaging')}
                >
                  <div className="w-8 h-8 rounded-lg bg-violet-500/10 flex items-center justify-center">
                    <MessageSquare className="h-4 w-4 text-violet-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Nachrichten</p>
                    <p className="text-xs text-muted-foreground">Team kontaktieren</p>
                  </div>
                </Button>

                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-12"
                  onClick={() => navigate('/feedback-entry')}
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
                    <ClipboardList className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Feedback eingeben</p>
                    <p className="text-xs text-muted-foreground">Agenten bewerten</p>
                  </div>
                </Button>
              </CardContent>
            </Card>

            {/* Today's Shifts Summary */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Heutige Schichten
                </CardTitle>
              </CardHeader>
              <CardContent>
                {liveStatus.filter(a => a.shift_start && !a.is_sick).length === 0 ? (
                  <p className="text-muted-foreground text-center py-6">
                    Keine Schichten geplant
                  </p>
                ) : (
                  <div className="space-y-2">
                    {liveStatus
                      .filter(a => a.shift_start && !a.is_sick)
                      .sort((a, b) => (a.shift_start || '').localeCompare(b.shift_start || ''))
                      .slice(0, 5)
                      .map((agent) => (
                        <div 
                          key={agent.agent_id}
                          className="flex items-center justify-between p-2 rounded-lg bg-muted/30"
                        >
                          <span className="text-sm font-medium truncate flex-1">
                            {agent.agent_name}
                          </span>
                          <span className="text-sm text-muted-foreground whitespace-nowrap ml-2">
                            {agent.shift_start} - {agent.shift_end}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
