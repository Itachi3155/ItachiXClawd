import { useState, useEffect } from "react";
import { format, subDays } from "date-fns";
import { de } from "date-fns/locale";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { 
  Users, Clock, Coffee, Play, Square, RefreshCw, Thermometer, 
  Palmtree, CalendarOff, ChevronDown, TrendingUp, TrendingDown,
  Timer, Briefcase, Target, FileText
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { calculateAgentTotalHours } from "@/lib/utils/agentHoursCalculator";
import { AgentTimeTrackingDetailModal } from "@/components/teamleader/AgentTimeTrackingDetailModal";

interface TeamSession {
  agent_id: string;
  agent_name: string;
  session_id: string | null;
  status: string;
  start_time: string | null;
  end_time: string | null;
  current_pause_start: string | null;
  planned_hours: number | null;
  gross_hours: number | null;
  net_hours: number | null;
  delta_hours: number | null;
  pause_small_total_minutes: number | null;
  pause_large_total_minutes: number | null;
  small_pauses: any[];
  large_pauses: any[];
}

interface TeamStats {
  totalAgents: number;
  activeAgents: number;
  onPauseAgents: number;
  loggedOutAgents: number;
  sickAgents: number;
  vacationAgents: number;
  dayOffAgents: number;
}

interface AgentDetails {
  plusMinusHours: number;
  totalPlannedHours: number;
  totalActualHours: number;
  remainingVacationDays: number;
  sickDaysThisYear: number;
  avgSmallPauseMinutes: number;
  avgLargePauseMinutes: number;
  avgProductiveHours: number;
  loading: boolean;
}

export default function TeamOverview() {
  const { user } = useAuth();
  const [teamSessions, setTeamSessions] = useState<TeamSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedAgentId, setExpandedAgentId] = useState<string | null>(null);
  const [agentDetails, setAgentDetails] = useState<Record<string, AgentDetails>>({});
  const [selectedAgentForDetail, setSelectedAgentForDetail] = useState<{ id: string; name: string } | null>(null);
  const [teamStats, setTeamStats] = useState<TeamStats>({
    totalAgents: 0,
    activeAgents: 0,
    onPauseAgents: 0,
    loggedOutAgents: 0,
    sickAgents: 0,
    vacationAgents: 0,
    dayOffAgents: 0
  });

  useEffect(() => {
    fetchTeamSessions(true);
    // Reduced polling interval: 60s instead of 30s
    const interval = setInterval(() => fetchTeamSessions(false), 60000);
    return () => clearInterval(interval);
  }, [user]);

  const fetchTeamSessions = async (showLoading = false) => {
    if (!user?.id) return;

    try {
      if (showLoading) setLoading(true);

      const { data, error } = await supabase.rpc('get_team_sessions_today');
      if (error) throw error;

      const sessions = (data || []).map((session: any) => ({
        agent_id: session.agent_id,
        agent_name: session.agent_name,
        session_id: session.session_id,
        status: session.status || 'logged_out',
        start_time: session.start_time,
        end_time: session.end_time,
        current_pause_start: session.current_pause_start,
        planned_hours: session.planned_hours,
        gross_hours: session.gross_hours,
        net_hours: session.net_hours,
        delta_hours: session.delta_hours,
        pause_small_total_minutes: session.pause_small_total_minutes || 0,
        pause_large_total_minutes: session.pause_large_total_minutes || 0,
        small_pauses: session.small_pauses || [],
        large_pauses: session.large_pauses || []
      }));

      setTeamSessions(sessions);

      const stats = sessions.reduce((acc: TeamStats, session: TeamSession) => {
        acc.totalAgents++;
        if (session.status === 'working') acc.activeAgents++;
        else if (session.status === 'pause_small' || session.status === 'pause_large') acc.onPauseAgents++;
        else if (session.status === 'sick') acc.sickAgents++;
        else if (session.status === 'vacation') acc.vacationAgents++;
        else if (session.status === 'day_off') acc.dayOffAgents++;
        else acc.loggedOutAgents++;
        return acc;
      }, {
        totalAgents: 0, activeAgents: 0, onPauseAgents: 0,
        loggedOutAgents: 0, sickAgents: 0, vacationAgents: 0, dayOffAgents: 0
      });

      setTeamStats(stats);
    } catch (error) {
      console.error('Error fetching team sessions:', error);
      toast({
        title: "Fehler",
        description: "Team-Daten konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchAgentDetails = async (agentId: string) => {
    if (agentDetails[agentId] && !agentDetails[agentId].loading) return;

    setAgentDetails(prev => ({
      ...prev,
      [agentId]: { ...prev[agentId], loading: true }
    }));

    try {
      const today = new Date();
      const yearStart = format(new Date(today.getFullYear(), 0, 1), 'yyyy-MM-dd');
      const sevenDaysAgo = format(subDays(today, 7), 'yyyy-MM-dd');
      const todayStr = format(today, 'yyyy-MM-dd');

      // Fetch all data in parallel - including new hours calculation
      const [workingHoursRes, sickDaysRes, recentSessionsRes, calculatedHours] = await Promise.all([
        // Get remaining vacation days
        supabase
          .from('working_hours')
          .select('remaining_vacation_days')
          .eq('agent_id', agentId)
          .maybeSingle(),
        // Get sick days for the year
        supabase
          .from('sick_days')
          .select('id', { count: 'exact' })
          .eq('agent_id', agentId)
          .gte('date', yearStart)
          .lte('date', todayStr),
        // Get last 7 days sessions for averages
        supabase
          .from('work_sessions')
          .select('pause_small_total_minutes, pause_large_total_minutes, net_hours')
          .eq('agent_id', agentId)
          .gte('date', sevenDaysAgo)
          .lte('date', todayStr)
          .not('start_time', 'is', null),
        // Calculate TOTAL hours from schedules and sessions
        calculateAgentTotalHours(agentId)
      ]);

      // Calculate averages from recent sessions
      const recentSessions = recentSessionsRes.data || [];
      const recentCount = recentSessions.length || 1;
      const avgSmallPause = recentSessions.reduce((sum, s) => sum + (s.pause_small_total_minutes || 0), 0) / recentCount;
      const avgLargePause = recentSessions.reduce((sum, s) => sum + (s.pause_large_total_minutes || 0), 0) / recentCount;
      const avgProductiveHours = recentSessions.reduce((sum, s) => sum + (s.net_hours || 0), 0) / recentCount;

      setAgentDetails(prev => ({
        ...prev,
        [agentId]: {
          plusMinusHours: calculatedHours.plusMinusHours,
          totalPlannedHours: calculatedHours.totalPlannedHours,
          totalActualHours: calculatedHours.totalActualHours,
          remainingVacationDays: workingHoursRes.data?.remaining_vacation_days || 0,
          sickDaysThisYear: sickDaysRes.count || 0,
          avgSmallPauseMinutes: Math.round(avgSmallPause),
          avgLargePauseMinutes: Math.round(avgLargePause),
          avgProductiveHours: Number(avgProductiveHours.toFixed(1)),
          loading: false
        }
      }));
    } catch (error) {
      console.error('Error fetching agent details:', error);
      setAgentDetails(prev => ({
        ...prev,
        [agentId]: { ...prev[agentId], loading: false }
      }));
    }
  };

  const handleAgentClick = (agentId: string) => {
    if (expandedAgentId === agentId) {
      setExpandedAgentId(null);
    } else {
      setExpandedAgentId(agentId);
      fetchAgentDetails(agentId);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'working':
        return <Badge className="bg-green-500/20 text-green-600 border-green-500/30">Aktiv</Badge>;
      case 'pause_small':
        return <Badge className="bg-yellow-500/20 text-yellow-600 border-yellow-500/30">Kleine Pause</Badge>;
      case 'pause_large':
        return <Badge className="bg-orange-500/20 text-orange-600 border-orange-500/30">Große Pause</Badge>;
      case 'logged_out':
        return <Badge className="bg-muted text-muted-foreground">Abgemeldet</Badge>;
      case 'sick':
        return <Badge className="bg-red-500/20 text-red-600 border-red-500/30">Krank</Badge>;
      case 'vacation':
        return <Badge className="bg-blue-500/20 text-blue-600 border-blue-500/30">Urlaub</Badge>;
      case 'day_off':
        return <Badge className="bg-purple-500/20 text-purple-600 border-purple-500/30">Frei</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getStatusIcon = (status: string) => {
    const iconClass = "h-5 w-5 shrink-0";
    switch (status) {
      case 'working':
        return <Play className={`${iconClass} text-green-500`} />;
      case 'pause_small':
      case 'pause_large':
        return <Coffee className={`${iconClass} text-yellow-500`} />;
      case 'logged_out':
        return <Square className={`${iconClass} text-muted-foreground`} />;
      case 'sick':
        return <Thermometer className={`${iconClass} text-red-500`} />;
      case 'vacation':
        return <Palmtree className={`${iconClass} text-blue-500`} />;
      case 'day_off':
        return <CalendarOff className={`${iconClass} text-purple-500`} />;
      default:
        return <Clock className={iconClass} />;
    }
  };

  const formatPlusMinusHours = (hours: number) => {
    const sign = hours >= 0 ? '+' : '';
    return `${sign}${hours.toFixed(1)}h`;
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6">
        <AgentPageHeader
          title="Team Übersicht"
          subtitle={`Heute, ${format(new Date(), 'EEEE, d. MMMM yyyy', { locale: de })}`}
          icon={Users}
        >
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => fetchTeamSessions(false)}
            className="gap-2 bg-white/20 border-white/30 text-white hover:bg-white/30"
          >
            <RefreshCw className="h-4 w-4" />
            Aktualisieren
          </Button>
        </AgentPageHeader>

        {/* Team Statistics */}
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Gesamt</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="text-2xl font-bold">{teamStats.totalAgents}</div>
              <p className="text-xs text-muted-foreground">Team-Mitglieder</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Aktiv</CardTitle>
              <Play className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="text-2xl font-bold text-green-600">{teamStats.activeAgents}</div>
              <p className="text-xs text-muted-foreground">arbeiten gerade</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Pause</CardTitle>
              <Coffee className="h-4 w-4 text-yellow-500" />
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="text-2xl font-bold text-yellow-600">{teamStats.onPauseAgents}</div>
              <p className="text-xs text-muted-foreground">in Pause</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Abgemeldet</CardTitle>
              <Square className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="text-2xl font-bold text-muted-foreground">{teamStats.loggedOutAgents}</div>
              <p className="text-xs text-muted-foreground">nicht eingestempelt</p>
            </CardContent>
          </Card>
        </div>

        {/* Agent List */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Team-Mitglieder
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {teamSessions.length === 0 ? (
              <div className="text-center py-8 px-4">
                <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">Keine Team-Mitglieder gefunden</h3>
                <p className="text-muted-foreground">
                  Sie sind derzeit keinem Projekt als Teamleiter zugewiesen oder es sind keine Agenten in Ihren Projekten.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {teamSessions.map((session) => (
                  <Collapsible 
                    key={session.agent_id}
                    open={expandedAgentId === session.agent_id}
                    onOpenChange={() => handleAgentClick(session.agent_id)}
                  >
                    <CollapsibleTrigger className="w-full">
                      <div className="flex items-center justify-between p-4 hover:bg-muted/50 transition-colors cursor-pointer">
                        <div className="flex items-center gap-3">
                          {getStatusIcon(session.status)}
                          <span className="font-medium text-left">{session.agent_name}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          {getStatusBadge(session.status)}
                          <ChevronDown 
                            className={`h-4 w-4 text-muted-foreground transition-transform ${
                              expandedAgentId === session.agent_id ? 'rotate-180' : ''
                            }`} 
                          />
                        </div>
                      </div>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="px-4 pb-4 pt-2 bg-muted/30">
                        {agentDetails[session.agent_id]?.loading ? (
                          <div className="flex items-center justify-center py-4">
                            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                          </div>
                        ) : agentDetails[session.agent_id] ? (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            {/* Plus/Minus Stunden GESAMT */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                {agentDetails[session.agent_id].plusMinusHours >= 0 ? (
                                  <TrendingUp className="h-4 w-4 text-green-500" />
                                ) : (
                                  <TrendingDown className="h-4 w-4 text-red-500" />
                                )}
                                <span className="text-xs text-muted-foreground">Plus/Minus Gesamt</span>
                              </div>
                              <p className={`text-lg font-bold ${
                                agentDetails[session.agent_id].plusMinusHours >= 0 
                                  ? 'text-green-600' 
                                  : 'text-red-600'
                              }`}>
                                {formatPlusMinusHours(agentDetails[session.agent_id].plusMinusHours)}
                              </p>
                            </div>

                            {/* Soll-Stunden GESAMT */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                <Target className="h-4 w-4 text-blue-500" />
                                <span className="text-xs text-muted-foreground">Soll Gesamt</span>
                              </div>
                              <p className="text-lg font-bold">
                                {agentDetails[session.agent_id].totalPlannedHours}h
                              </p>
                            </div>

                            {/* Ist-Stunden GESAMT */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                <Clock className="h-4 w-4 text-primary" />
                                <span className="text-xs text-muted-foreground">Ist Gesamt</span>
                              </div>
                              <p className="text-lg font-bold text-primary">
                                {agentDetails[session.agent_id].totalActualHours}h
                              </p>
                            </div>

                            {/* Urlaubstage */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                <Palmtree className="h-4 w-4 text-blue-500" />
                                <span className="text-xs text-muted-foreground">Resturlaub</span>
                              </div>
                              <p className="text-lg font-bold text-blue-600">
                                {agentDetails[session.agent_id].remainingVacationDays} Tage
                              </p>
                            </div>

                            {/* Kranktage Jahr */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                <Thermometer className="h-4 w-4 text-red-500" />
                                <span className="text-xs text-muted-foreground">Kranktage (Jahr)</span>
                              </div>
                              <p className="text-lg font-bold">
                                {agentDetails[session.agent_id].sickDaysThisYear} Tage
                              </p>
                            </div>

                            {/* Durchschnittliche kleine Pause */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                <Coffee className="h-4 w-4 text-yellow-500" />
                                <span className="text-xs text-muted-foreground">Kl. Pause/Tag</span>
                              </div>
                              <p className="text-lg font-bold">
                                {agentDetails[session.agent_id].avgSmallPauseMinutes} min
                              </p>
                            </div>

                            {/* Durchschnittliche große Pause */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                <Timer className="h-4 w-4 text-orange-500" />
                                <span className="text-xs text-muted-foreground">Gr. Pause/Tag</span>
                              </div>
                              <p className="text-lg font-bold">
                                {agentDetails[session.agent_id].avgLargePauseMinutes} min
                              </p>
                            </div>

                            {/* Durchschnittliche produktive Zeit */}
                            <div className="bg-background rounded-lg p-3 border">
                              <div className="flex items-center gap-2 mb-1">
                                <Briefcase className="h-4 w-4 text-primary" />
                                <span className="text-xs text-muted-foreground">Produktiv/Tag</span>
                              </div>
                              <p className="text-lg font-bold text-primary">
                                {agentDetails[session.agent_id].avgProductiveHours}h
                              </p>
                            </div>

                            {/* Details Button */}
                            <div className="col-span-2 md:col-span-4 pt-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full gap-2"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedAgentForDetail({ id: session.agent_id, name: session.agent_name });
                                }}
                              >
                                <FileText className="h-4 w-4" />
                                Zeiterfassung Details anzeigen
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-muted-foreground text-sm">Keine Daten verfügbar</p>
                        )}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Agent Time Tracking Detail Modal */}
      <AgentTimeTrackingDetailModal
        open={!!selectedAgentForDetail}
        onOpenChange={(open) => !open && setSelectedAgentForDetail(null)}
        agentId={selectedAgentForDetail?.id || ''}
        agentName={selectedAgentForDetail?.name || ''}
      />
    </DashboardLayout>
  );
}
