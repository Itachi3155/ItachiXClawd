import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  LayoutDashboard, Play, Pause, UserX, TrendingUp, 
  Clock, RefreshCw, AlertTriangle, ChevronRight, 
  Calendar, Thermometer, Users
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format, startOfWeek, endOfWeek, addWeeks } from "date-fns";
import { de } from "date-fns/locale";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { cn } from "@/lib/utils";

interface ProjectStats {
  id: string;
  name: string;
  description?: string;
  teamleaders: Array<{ id: string; name: string }>;
  agentCount: number;
  coveragePercent: number;
  activeAgents: number;
  pausedAgents: number;
  offlineAgents: number;
  requiredAgents: number;
}

export default function WMFDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [pendingVacations, setPendingVacations] = useState(0);
  const [pendingSickRequests, setPendingSickRequests] = useState(0);
  const [missingSchedules, setMissingSchedules] = useState(0);
  const [anomalies, setAnomalies] = useState(0);

  useEffect(() => {
    if (profile?.id) {
      fetchProjects();
      
      // Reduced polling interval: 60s instead of 10s
      const interval = setInterval(fetchProjects, 60000);
      return () => clearInterval(interval);
    }
  }, [profile]);

  const fetchProjects = async () => {
    if (!profile?.id) return;

    try {
      const { data: wmfProjects, error: wmfError } = await supabase
        .from('project_wmf')
        .select('project_id')
        .eq('wmf_id', profile.id);

      if (wmfError) throw wmfError;

      const projectIds = wmfProjects?.map(p => p.project_id) || [];

      if (projectIds.length === 0) {
        setProjects([]);
        setLoading(false);
        setLastUpdate(new Date());
        return;
      }

      const { data: projectsData, error: projectsError } = await supabase
        .from('projects')
        .select('id, name, description')
        .in('id', projectIds)
        .order('name', { ascending: true });

      if (projectsError) throw projectsError;

      const projectStats = await Promise.all(
        (projectsData || []).map(async (project) => {
          const { data: teamleadersData } = await supabase
            .from('project_teamleaders')
            .select('teamleader_id, users!project_teamleaders_teamleader_id_fkey(id, name)')
            .eq('project_id', project.id);

          const teamleaders = teamleadersData?.map(tl => ({
            id: (tl.users as any)?.id || '',
            name: (tl.users as any)?.name || 'Unbekannt'
          })) || [];

          const { count: agentCount } = await supabase
            .from('project_agents')
            .select('*', { count: 'exact', head: true })
            .eq('project_id', project.id);

          const today = new Date().toISOString().split('T')[0];
          const now = new Date();
          const currentTime = now.toTimeString().split(' ')[0].substring(0, 5);

          const { data: shiftsData } = await supabase
            .from('shift_plans')
            .select('required_agents')
            .eq('project_id', project.id)
            .eq('date', today)
            .lte('start_time', currentTime)
            .gte('end_time', currentTime);

          const requiredAgents = shiftsData?.reduce((sum, shift) => sum + (shift.required_agents || 0), 0) || 0;

          const { data: sessionsData } = await supabase
            .from('work_sessions')
            .select('status, agent_id')
            .eq('project_id', project.id)
            .eq('date', today)
            .not('start_time', 'is', null);

          const activeAgents = sessionsData?.filter(s => 
            s.status === 'working' || s.status === 'logged_in'
          ).length || 0;

          const pausedAgents = sessionsData?.filter(s => 
            s.status === 'paused_small' || s.status === 'paused_large'
          ).length || 0;

          const totalLoggedIn = sessionsData?.length || 0;
          const offlineAgents = (agentCount || 0) - totalLoggedIn;

          const coveragePercent = requiredAgents > 0 
            ? Math.round((activeAgents / requiredAgents) * 100) 
            : (activeAgents > 0 ? 100 : 0);

          return {
            id: project.id,
            name: project.name,
            description: project.description,
            teamleaders,
            agentCount: agentCount || 0,
            coveragePercent,
            activeAgents,
            pausedAgents,
            offlineAgents: Math.max(0, offlineAgents),
            requiredAgents,
          };
        })
      );

      setProjects(projectStats);
      setLastUpdate(new Date());

      // Fetch pending vacations
      const { count: vacationCount } = await supabase
        .from('vacations')
        .select('*', { count: 'exact', head: true })
        .in('project_id', projectIds)
        .eq('status', 'requested');
      setPendingVacations(vacationCount || 0);

      // Fetch pending sick requests
      const { count: sickCount } = await supabase
        .from('sick_requests')
        .select('*', { count: 'exact', head: true })
        .in('project_id', projectIds)
        .eq('status', 'pending');
      setPendingSickRequests(sickCount || 0);

      // Check for agents without schedule next week
      const nextWeekStart = startOfWeek(addWeeks(new Date(), 1), { weekStartsOn: 1 });
      const nextWeekEnd = endOfWeek(addWeeks(new Date(), 1), { weekStartsOn: 1 });
      
      const { data: agentsWithSchedule } = await supabase
        .from('shift_overrides')
        .select('agent_id')
        .gte('date', format(nextWeekStart, 'yyyy-MM-dd'))
        .lte('date', format(nextWeekEnd, 'yyyy-MM-dd'));
      
      const agentsWithScheduleIds = new Set(agentsWithSchedule?.map(s => s.agent_id) || []);
      
      const { data: allAgents } = await supabase
        .from('project_agents')
        .select('agent_id')
        .in('project_id', projectIds);
      
      const agentsWithoutSchedule = (allAgents || []).filter(a => !agentsWithScheduleIds.has(a.agent_id));
      setMissingSchedules(agentsWithoutSchedule.length);

      // Check for anomalies (sessions without end_time today)
      const today = new Date().toISOString().split('T')[0];
      const { count: anomalyCount } = await supabase
        .from('work_sessions')
        .select('*', { count: 'exact', head: true })
        .in('project_id', projectIds)
        .eq('date', today)
        .not('start_time', 'is', null)
        .is('end_time', null)
        .in('status', ['working', 'logged_in']);

      setAnomalies(anomalyCount || 0);

    } catch (error) {
      console.error('Error fetching projects:', error);
    } finally {
      setLoading(false);
    }
  };

  const navigateToProject = (path: string) => {
    if (projects.length >= 1) {
      navigate(`/wmf/project/${projects[0].id}/${path}`);
    }
  };

  const getCoverageColor = (percent: number) => {
    if (percent >= 80) return "text-emerald-600";
    if (percent >= 50) return "text-amber-600";
    return "text-destructive";
  };

  const totalAgents = projects.reduce((sum, p) => sum + p.agentCount, 0);
  const totalActive = projects.reduce((sum, p) => sum + p.activeAgents, 0);
  const totalPaused = projects.reduce((sum, p) => sum + p.pausedAgents, 0);
  const totalOffline = projects.reduce((sum, p) => sum + p.offlineAgents, 0);
  const avgCoverage = projects.length > 0
    ? Math.round(projects.reduce((sum, p) => sum + p.coveragePercent, 0) / projects.length)
    : 0;
  
  const criticalProjects = projects.filter(p => p.coveragePercent < 50 && p.requiredAgents > 0);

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
        {/* Gradient Header */}
        <AgentPageHeader 
          title={`Willkommen, ${profile?.name?.split(' ')[0] || 'WMF'}`}
          subtitle={format(new Date(), "EEEE, d. MMMM yyyy", { locale: de })}
          icon={LayoutDashboard}
        >
          <div className="flex items-center gap-2 text-sm text-primary-foreground/80">
            <Clock className="h-4 w-4" />
            <span>{format(lastUpdate, 'HH:mm:ss')}</span>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={fetchProjects}
              className="h-8 w-8 p-0 hover:bg-white/20"
            >
              <RefreshCw className="h-4 w-4 text-primary-foreground" />
            </Button>
          </div>
        </AgentPageHeader>

        {/* Critical Projects Alert */}
        {criticalProjects.length > 0 && (
          <Card className="border-destructive/50 bg-destructive/5">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="h-10 w-10 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-destructive">
                  {criticalProjects.length} Projekt(e) unterbesetzt
                </p>
                <p className="text-sm text-muted-foreground truncate">
                  {criticalProjects.map(p => p.name).join(', ')}
                </p>
              </div>
              {criticalProjects.length === 1 && (
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => navigate(`/wmf/project/${criticalProjects[0].id}`)}
                  className="flex-shrink-0"
                >
                  Anzeigen
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Live Status Summary - 4 Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
          <Card className="border-l-4 border-l-emerald-500">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Aktiv</p>
                  <p className="text-2xl font-bold text-emerald-600">{totalActive}</p>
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
                  <p className="text-2xl font-bold text-blue-600">{totalPaused}</p>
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
                  <p className="text-2xl font-bold text-muted-foreground">{totalOffline}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                  <UserX className="h-5 w-5 text-muted-foreground" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-primary">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Ø Abdeckung</p>
                  <p className={cn("text-2xl font-bold", getCoverageColor(avgCoverage))}>
                    {avgCoverage}%
                  </p>
                </div>
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <TrendingUp className="h-5 w-5 text-primary" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Two-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 lg:gap-6">
          {/* Left: Projects (3/5) */}
          <div className="lg:col-span-3 space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Users className="h-5 w-5" />
                  Meine Projekte ({projects.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {projects.length === 0 ? (
                  <div className="text-center py-8">
                    <AlertTriangle className="mx-auto h-12 w-12 text-muted-foreground mb-3" />
                    <p className="text-muted-foreground">
                      Keine Projekte zugewiesen.
                    </p>
                  </div>
                ) : (
                  projects.map((project) => (
                    <div 
                      key={project.id}
                      onClick={() => navigate(`/wmf/project/${project.id}`)}
                      className="flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 cursor-pointer group transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={cn(
                          "w-3 h-3 rounded-full flex-shrink-0",
                          project.coveragePercent >= 80 ? "bg-emerald-500" :
                          project.coveragePercent >= 50 ? "bg-amber-500" : "bg-destructive"
                        )} />
                        
                        <div className="min-w-0">
                          <p className="font-medium truncate">{project.name}</p>
                          <div className="flex items-center gap-3 text-sm text-muted-foreground">
                            <span>{project.agentCount} Agenten</span>
                            <span className="flex items-center gap-1">
                              <Play className="h-3 w-3 text-emerald-500" />
                              {project.activeAgents}
                            </span>
                            <span className="flex items-center gap-1">
                              <Pause className="h-3 w-3 text-blue-500" />
                              {project.pausedAgents}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-4 flex-shrink-0">
                        <div className="text-right">
                          <p className={cn(
                            "text-lg font-bold",
                            getCoverageColor(project.coveragePercent)
                          )}>
                            {project.coveragePercent}%
                          </p>
                          <p className="text-xs text-muted-foreground">Abdeckung</p>
                        </div>
                        
                        <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors" />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Quick Actions (2/5) */}
          <div className="lg:col-span-2 space-y-4">
            {/* Quick Actions */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Schnellzugriff</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-14"
                  onClick={() => navigateToProject('time-tracking-management')}
                  disabled={projects.length === 0}
                >
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Clock className="h-4 w-4 text-primary" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Zeiterfassung</p>
                    <p className="text-xs text-muted-foreground">Sessions verwalten</p>
                  </div>
                </Button>

                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-14"
                  onClick={() => navigateToProject('vacations')}
                  disabled={projects.length === 0}
                >
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <Calendar className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Urlaubsanträge</p>
                    <p className="text-xs text-muted-foreground">Anträge bearbeiten</p>
                  </div>
                </Button>

                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-14"
                  onClick={() => navigateToProject('absences')}
                  disabled={projects.length === 0}
                >
                  <div className="w-9 h-9 rounded-lg bg-amber-500/10 flex items-center justify-center">
                    <Thermometer className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Abwesenheiten</p>
                    <p className="text-xs text-muted-foreground">Krank & Sonstiges</p>
                  </div>
                </Button>

                <Button 
                  variant="outline" 
                  className="w-full justify-start gap-3 h-14"
                  onClick={() => navigateToProject('shift-planning')}
                  disabled={projects.length === 0}
                >
                  <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <Users className="h-4 w-4 text-blue-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium">Schichtplanung</p>
                    <p className="text-xs text-muted-foreground">Planung & Forecast</p>
                  </div>
                </Button>
              </CardContent>
            </Card>

            {/* Current Tasks */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Aktuelle Aufgaben</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {pendingVacations > 0 && (
                  <div 
                    onClick={() => navigateToProject('vacations')}
                    className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Calendar className="h-4 w-4 text-emerald-600" />
                      <span className="text-sm">Urlaubsanträge</span>
                    </div>
                    <Badge variant="secondary">{pendingVacations}</Badge>
                  </div>
                )}

                {pendingSickRequests > 0 && (
                  <div 
                    onClick={() => navigateToProject('absences')}
                    className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Thermometer className="h-4 w-4 text-amber-600" />
                      <span className="text-sm">Krankmeldungen</span>
                    </div>
                    <Badge variant="secondary">{pendingSickRequests}</Badge>
                  </div>
                )}

                {missingSchedules > 0 && (
                  <div 
                    onClick={() => navigateToProject('shift-planning')}
                    className="flex items-center justify-between p-3 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950/30 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <span className="text-sm">Schichtplan nächste Woche</span>
                    </div>
                    <Badge variant="outline" className="text-amber-600 border-amber-300">
                      {missingSchedules} Agenten
                    </Badge>
                  </div>
                )}

                {anomalies > 0 && (
                  <div 
                    onClick={() => navigateToProject('time-tracking-management')}
                    className="flex items-center justify-between p-3 rounded-lg border border-destructive/30 bg-destructive/5 hover:bg-destructive/10 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                      <span className="text-sm">Aktive Sessions</span>
                    </div>
                    <Badge variant="destructive">{anomalies}</Badge>
                  </div>
                )}

                {pendingVacations === 0 && pendingSickRequests === 0 && 
                 missingSchedules === 0 && anomalies === 0 && (
                  <div className="text-center py-4 text-muted-foreground text-sm">
                    Keine offenen Aufgaben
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
