import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Progress } from "@/components/ui/progress";
import { Users, Clock, Search, Play, Pause, LogOut, CalendarIcon, TrendingUp, Briefcase, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { format, subDays, startOfMonth, endOfMonth } from "date-fns";
import { de } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface Project {
  id: string;
  name: string;
  description: string | null;
  agent_count: number;
}

interface Agent {
  id: string;
  name: string;
  email: string;
  monthly_contract_hours: number;
  current_month_hours: number;
  fulfillment_percent: number;
}

interface WorkSession {
  id: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  status: string;
  gross_hours: number | null;
  net_hours: number | null;
  pause_small_total_minutes: number | null;
  pause_large_total_minutes: number | null;
}

export default function AllAgentsOverview() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [filteredAgents, setFilteredAgents] = useState<Agent[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [workSessions, setWorkSessions] = useState<WorkSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  
  // Date filter state
  const [dateFrom, setDateFrom] = useState<Date>(subDays(new Date(), 30));
  const [dateTo, setDateTo] = useState<Date>(new Date());

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    if (selectedProject) {
      fetchProjectAgents(selectedProject.id);
    }
  }, [selectedProject]);

  useEffect(() => {
    if (searchTerm.trim() === "") {
      setFilteredAgents(agents);
    } else {
      const term = searchTerm.toLowerCase();
      setFilteredAgents(
        agents.filter(
          agent =>
            agent.name.toLowerCase().includes(term) ||
            agent.email.toLowerCase().includes(term)
        )
      );
    }
  }, [searchTerm, agents]);

  useEffect(() => {
    if (selectedAgent) {
      fetchWorkSessions(selectedAgent.id);
    }
  }, [dateFrom, dateTo]);

  const fetchProjects = async () => {
    try {
      setLoading(true);

      const { data: projectsData, error } = await supabase
        .from('projects')
        .select('id, name, description')
        .order('name');

      if (error) throw error;

      // Get agent counts for each project
      const projectsWithCounts = await Promise.all(
        (projectsData || []).map(async (project) => {
          const { count } = await supabase
            .from('project_agents')
            .select('id', { count: 'exact', head: true })
            .eq('project_id', project.id);

          return {
            ...project,
            agent_count: count || 0
          };
        })
      );

      setProjects(projectsWithCounts);
    } catch (error) {
      console.error('Error fetching projects:', error);
      toast({
        title: "Fehler",
        description: "Projekte konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchProjectAgents = async (projectId: string) => {
    try {
      setAgentsLoading(true);
      setSearchTerm("");

      const now = new Date();
      const monthStart = format(startOfMonth(now), 'yyyy-MM-dd');
      const monthEnd = format(endOfMonth(now), 'yyyy-MM-dd');

      const { data: agentsData, error } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner(id, name, email, monthly_contract_hours)
        `)
        .eq('project_id', projectId);

      if (error) throw error;

      const agentIds = (agentsData || []).map(item => item.agent_id);

      // Fetch work sessions for current month
      const { data: workSessionsData } = await supabase
        .from('work_sessions')
        .select('agent_id, net_hours')
        .in('agent_id', agentIds)
        .gte('date', monthStart)
        .lte('date', monthEnd);

      // Calculate hours per agent
      const hoursPerAgent = (workSessionsData || []).reduce((acc, session) => {
        const agentId = session.agent_id;
        acc[agentId] = (acc[agentId] || 0) + (Number(session.net_hours) || 0);
        return acc;
      }, {} as Record<string, number>);

      const agentsList: Agent[] = (agentsData || []).map(item => {
        const contractHours = Number((item.users as any).monthly_contract_hours) || 160;
        const currentHours = hoursPerAgent[item.agent_id] || 0;
        const fulfillment = contractHours > 0 ? (currentHours / contractHours) * 100 : 0;

        return {
          id: item.agent_id,
          name: (item.users as any).name,
          email: (item.users as any).email,
          monthly_contract_hours: contractHours,
          current_month_hours: currentHours,
          fulfillment_percent: Math.min(fulfillment, 150)
        };
      });

      setAgents(agentsList.sort((a, b) => a.name.localeCompare(b.name)));
      setFilteredAgents(agentsList.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast({
        title: "Fehler",
        description: "Agenten konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setAgentsLoading(false);
    }
  };

  const fetchWorkSessions = async (agentId: string) => {
    try {
      setSessionsLoading(true);

      const fromDate = format(dateFrom, 'yyyy-MM-dd');
      const toDate = format(dateTo, 'yyyy-MM-dd');

      const { data, error } = await supabase
        .from('work_sessions')
        .select('id, date, start_time, end_time, status, gross_hours, net_hours, pause_small_total_minutes, pause_large_total_minutes')
        .eq('agent_id', agentId)
        .gte('date', fromDate)
        .lte('date', toDate)
        .order('date', { ascending: false });

      if (error) throw error;

      setWorkSessions(data || []);
    } catch (error) {
      console.error('Error fetching work sessions:', error);
      toast({
        title: "Fehler",
        description: "Stempelzeiten konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setSessionsLoading(false);
    }
  };

  const handleAgentClick = (agent: Agent) => {
    setSelectedAgent(agent);
    fetchWorkSessions(agent.id);
  };

  const formatTime = (timestamp: string | null) => {
    if (!timestamp) return "-";
    return format(new Date(timestamp), 'HH:mm', { locale: de });
  };

  const formatHours = (hours: number | null) => {
    if (hours === null || hours === undefined) return "-";
    return `${hours.toFixed(2)}h`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'working':
        return <Badge className="bg-green-500/20 text-green-700 border-green-300"><Play className="h-3 w-3 mr-1" />Arbeitet</Badge>;
      case 'pause_small':
      case 'pause_large':
        return <Badge className="bg-yellow-500/20 text-yellow-700 border-yellow-300"><Pause className="h-3 w-3 mr-1" />Pause</Badge>;
      case 'logged_out':
        return <Badge className="bg-muted text-muted-foreground"><LogOut className="h-3 w-3 mr-1" />Ausgestempelt</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const totalNetHours = workSessions.reduce((sum, s) => sum + (s.net_hours || 0), 0);
  const totalGrossHours = workSessions.reduce((sum, s) => sum + (s.gross_hours || 0), 0);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  // Project selection view
  if (!selectedProject) {
    return (
      <DashboardLayout>
        <div className="space-y-4 sm:space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Alle Agenten</h1>
            <p className="text-muted-foreground">
              Wählen Sie ein Projekt, um die zugehörigen Agenten anzuzeigen
            </p>
          </div>

          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map(project => (
              <Card
                key={project.id}
                className="cursor-pointer hover:shadow-md transition-all duration-200 hover:border-primary/30"
                onClick={() => setSelectedProject(project)}
              >
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <Briefcase className="h-6 w-6 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-lg truncate">{project.name}</h3>
                      {project.description && (
                        <p className="text-sm text-muted-foreground truncate">{project.description}</p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">{project.agent_count} Agenten</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {projects.length === 0 && (
            <Card>
              <CardContent className="text-center py-12">
                <Briefcase className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">Keine Projekte gefunden</h3>
                <p className="text-muted-foreground">Es sind noch keine Projekte angelegt.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </DashboardLayout>
    );
  }

  // Agents view for selected project
  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedProject(null);
                setAgents([]);
                setFilteredAgents([]);
              }}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Zurück
            </Button>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{selectedProject.name}</h1>
              <p className="text-muted-foreground">
                {agents.length} Agenten - Klicken Sie auf einen Agenten für die Stempelzeiten
              </p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Agent suchen..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {agentsLoading ? (
          <div className="flex items-center justify-center h-48">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : (
          <>
            {/* Agents Grid */}
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredAgents.map(agent => {
                const getFulfillmentColor = (percent: number) => {
                  if (percent >= 90) return "text-green-600";
                  if (percent >= 70) return "text-yellow-600";
                  return "text-red-600";
                };

                const getProgressColor = (percent: number) => {
                  if (percent >= 90) return "bg-green-500";
                  if (percent >= 70) return "bg-yellow-500";
                  return "bg-red-500";
                };

                return (
                  <Card
                    key={agent.id}
                    className="cursor-pointer hover:shadow-md transition-all duration-200 hover:border-primary/30"
                    onClick={() => handleAgentClick(agent)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3 mb-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                          <Users className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold truncate">{agent.name}</h3>
                          <p className="text-sm text-muted-foreground truncate">{agent.email}</p>
                        </div>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                      </div>
                      
                      {/* Contract hours & fulfillment */}
                      <div className="space-y-2 pt-2 border-t">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Vertrag:</span>
                          <span className="font-medium">{agent.monthly_contract_hours}h/Monat</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Geleistet:</span>
                          <span className="font-medium">{agent.current_month_hours.toFixed(1)}h</span>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground flex items-center gap-1">
                              <TrendingUp className="h-3 w-3" />
                              Erfüllung:
                            </span>
                            <span className={cn("font-semibold", getFulfillmentColor(agent.fulfillment_percent))}>
                              {agent.fulfillment_percent.toFixed(0)}%
                            </span>
                          </div>
                          <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <div 
                              className={cn("h-full transition-all", getProgressColor(agent.fulfillment_percent))}
                              style={{ width: `${Math.min(agent.fulfillment_percent, 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {filteredAgents.length === 0 && (
              <Card>
                <CardContent className="text-center py-12">
                  <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Keine Agenten gefunden</h3>
                  <p className="text-muted-foreground">
                    {searchTerm ? "Keine Agenten entsprechen Ihrer Suche." : "Diesem Projekt sind keine Agenten zugewiesen."}
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {/* Work Sessions Dialog */}
        <Dialog open={!!selectedAgent} onOpenChange={(open) => !open && setSelectedAgent(null)}>
          <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <Clock className="h-5 w-5" />
                Stempelzeiten - {selectedAgent?.name}
              </DialogTitle>
            </DialogHeader>

            {/* Date Filter */}
            <div className="flex flex-wrap items-center gap-3 py-3 border-b">
              <span className="text-sm font-medium">Zeitraum:</span>
              
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-[140px] justify-start text-left font-normal",
                      !dateFrom && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateFrom ? format(dateFrom, "dd.MM.yyyy", { locale: de }) : "Von"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dateFrom}
                    onSelect={(date) => date && setDateFrom(date)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                    locale={de}
                  />
                </PopoverContent>
              </Popover>

              <span className="text-muted-foreground">bis</span>

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-[140px] justify-start text-left font-normal",
                      !dateTo && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateTo ? format(dateTo, "dd.MM.yyyy", { locale: de }) : "Bis"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dateTo}
                    onSelect={(date) => date && setDateTo(date)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                    locale={de}
                  />
                </PopoverContent>
              </Popover>

              {/* Quick filters */}
              <div className="flex gap-2 ml-auto">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDateFrom(subDays(new Date(), 7));
                    setDateTo(new Date());
                  }}
                >
                  7 Tage
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDateFrom(subDays(new Date(), 30));
                    setDateTo(new Date());
                  }}
                >
                  30 Tage
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDateFrom(subDays(new Date(), 90));
                    setDateTo(new Date());
                  }}
                >
                  90 Tage
                </Button>
              </div>
            </div>

            {/* Summary */}
            {!sessionsLoading && workSessions.length > 0 && (
              <div className="flex gap-4 py-2">
                <div className="text-sm">
                  <span className="text-muted-foreground">Eintraege:</span>{" "}
                  <span className="font-semibold">{workSessions.length}</span>
                </div>
                <div className="text-sm">
                  <span className="text-muted-foreground">Brutto gesamt:</span>{" "}
                  <span className="font-semibold">{totalGrossHours.toFixed(2)}h</span>
                </div>
                <div className="text-sm">
                  <span className="text-muted-foreground">Netto gesamt:</span>{" "}
                  <span className="font-semibold text-primary">{totalNetHours.toFixed(2)}h</span>
                </div>
              </div>
            )}

            {sessionsLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : workSessions.length === 0 ? (
              <div className="text-center py-12">
                <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">Keine Stempelzeiten</h3>
                <p className="text-muted-foreground">
                  Für den gewählten Zeitraum wurden keine Einträge gefunden.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Datum</TableHead>
                      <TableHead>Start</TableHead>
                      <TableHead>Ende</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Brutto</TableHead>
                      <TableHead className="text-right">Netto</TableHead>
                      <TableHead className="text-right">Kleine Pause</TableHead>
                      <TableHead className="text-right">Grosse Pause</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {workSessions.map(session => (
                      <TableRow key={session.id}>
                        <TableCell className="font-medium">
                          {format(new Date(session.date), 'dd.MM.yyyy', { locale: de })}
                        </TableCell>
                        <TableCell>{formatTime(session.start_time)}</TableCell>
                        <TableCell>{formatTime(session.end_time)}</TableCell>
                        <TableCell>{getStatusBadge(session.status)}</TableCell>
                        <TableCell className="text-right">{formatHours(session.gross_hours)}</TableCell>
                        <TableCell className="text-right font-medium">{formatHours(session.net_hours)}</TableCell>
                        <TableCell className="text-right">
                          {session.pause_small_total_minutes ? `${session.pause_small_total_minutes} min` : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          {session.pause_large_total_minutes ? `${session.pause_large_total_minutes} min` : "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
