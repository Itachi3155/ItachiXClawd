import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Briefcase, Users, Trophy, ArrowLeft, Phone, Target, Eye, MessageSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { format, startOfMonth, subMonths } from "date-fns";
import AgentDetailView from "@/components/team/AgentDetailView";

interface Project {
  id: string;
  name: string;
  description: string;
  created_at: string;
  teamleader_count: number;
  agent_count: number;
}

interface TeamAgent {
  id: string;
  name: string;
  email: string;
  plus_minus_hours: number;
  remaining_vacation_days: number;
  klarmobil_calls: number;
  freenet_calls: number;
  klarmobil_netto_sales: number;
  freenet_netto_sales: number;
  total_netto_sales: number;
}

interface AgentRanking {
  agent_id: string;
  agent_name: string;
  agent_email: string;
  ncr_average: number;
  position: number;
  is_disqualified: boolean;
  trend?: 'up' | 'down' | 'same';
}

interface TeamleaderMessage {
  id: string;
  agent_id: string;
  agent_name: string;
  title: string;
  message: string;
  created_by_name: string;
  created_at: string;
}

export default function ProjectOverview() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
  const [teamAgents, setTeamAgents] = useState<TeamAgent[]>([]);
  const [rankings, setRankings] = useState<AgentRanking[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [messages, setMessages] = useState<TeamleaderMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [teamLoading, setTeamLoading] = useState(false);

  // Generate month options for the last 12 months
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const month = subMonths(new Date(), i);
    return {
      value: format(month, 'yyyy-MM'),
      label: format(month, 'MMMM yyyy'),
      date: month
    };
  });

  useEffect(() => {
    fetchProjects();
  }, [user]);

  useEffect(() => {
    if (selectedProject) {
      fetchProjectData();
    }
  }, [selectedProject, selectedMonth]);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      
      const { data: projectsData, error } = await supabase
        .from('projects')
        .select(`
          id,
          name,
          description,
          created_at
        `)
        .order('name');

      if (error) throw error;

      // Get teamleader and agent counts for each project
      const projectsWithCounts = await Promise.all(
        (projectsData || []).map(async (project) => {
          const [teamleadersResult, agentsResult] = await Promise.all([
            supabase
              .from('project_teamleaders')
              .select('id')
              .eq('project_id', project.id),
            supabase
              .from('project_agents')
              .select('id')
              .eq('project_id', project.id)
          ]);

          return {
            ...project,
            teamleader_count: teamleadersResult.data?.length || 0,
            agent_count: agentsResult.data?.length || 0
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

  const fetchProjectData = async () => {
    if (!selectedProject) return;

    try {
      setTeamLoading(true);

      // Get project agents
      const { data: agentsData, error: agentsError } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner(
            id,
            name,
            email
          )
        `)
        .eq('project_id', selectedProject.id);

      if (agentsError) throw agentsError;

      // Get working hours for agents
      const agentIds = (agentsData || []).map(item => item.agent_id);
      const { data: workingHoursData } = await supabase
        .from('working_hours')
        .select('agent_id, plus_minus_hours, remaining_vacation_days')
        .in('agent_id', agentIds);

      // Get sales data for the selected month
      const monthStart = format(startOfMonth(selectedMonth), 'yyyy-MM-dd');
      const monthEnd = format(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0), 'yyyy-MM-dd');
      
      const { data: salesData } = await supabase
        .from('sales')
        .select('agent_id, category, calls, sales, cancellations, netto_conversion_rate')
        .in('agent_id', agentIds)
        .eq('project_id', selectedProject.id)
        .in('category', ['klarmobil', 'freenet'])
        .gte('date', monthStart)
        .lte('date', monthEnd);

      // Process team data
      const teamAgentsList = (agentsData || []).map(item => {
        const agent = item.users;
        const workingHours = workingHoursData?.find(wh => wh.agent_id === item.agent_id);
        
        const klarmobilSales = salesData?.filter(sale => sale.agent_id === item.agent_id && sale.category === 'klarmobil') || [];
        const freenetSales = salesData?.filter(sale => sale.agent_id === item.agent_id && sale.category === 'freenet') || [];
        
        const klarmobilCalls = klarmobilSales.reduce((sum, sale) => sum + (Number(sale.calls) || 0), 0);
        const freenetCalls = freenetSales.reduce((sum, sale) => sum + (Number(sale.calls) || 0), 0);
        
        const klarmobilSalesTotal = klarmobilSales.reduce((sum, sale) => sum + (Number(sale.sales) || 0), 0);
        const klarmobilCancellations = klarmobilSales.reduce((sum, sale) => sum + (Number(sale.cancellations) || 0), 0);
        const klarmobilNettoSales = klarmobilSalesTotal - klarmobilCancellations;
        
        const freenetSalesTotal = freenetSales.reduce((sum, sale) => sum + (Number(sale.sales) || 0), 0);
        const freenetCancellations = freenetSales.reduce((sum, sale) => sum + (Number(sale.cancellations) || 0), 0);
        const freenetNettoSales = freenetSalesTotal - freenetCancellations;
        
        return {
          id: item.agent_id,
          name: agent.name,
          email: agent.email,
          plus_minus_hours: Number(workingHours?.plus_minus_hours) || 0,
          remaining_vacation_days: Number(workingHours?.remaining_vacation_days) || 20,
          klarmobil_calls: klarmobilCalls,
          freenet_calls: freenetCalls,
          klarmobil_netto_sales: klarmobilNettoSales,
          freenet_netto_sales: freenetNettoSales,
          total_netto_sales: klarmobilNettoSales + freenetNettoSales
        };
      });

      setTeamAgents(teamAgentsList.sort((a, b) => a.name.localeCompare(b.name)));

      // Calculate rankings
      const rankingsData: AgentRanking[] = teamAgentsList.map(agent => {
        const agentSales = salesData?.filter(sale => sale.agent_id === agent.id) || [];
        const freenetNCR = agentSales.filter(s => s.category === 'freenet').map(s => s.netto_conversion_rate || 0);
        const klarmobilNCR = agentSales.filter(s => s.category === 'klarmobil').map(s => s.netto_conversion_rate || 0);
        
        const freenetAvg = freenetNCR.length > 0 ? freenetNCR.reduce((a, b) => a + b, 0) / freenetNCR.length : 0;
        const klarmobilAvg = klarmobilNCR.length > 0 ? klarmobilNCR.reduce((a, b) => a + b, 0) / klarmobilNCR.length : 0;
        
        let overallNCR = 0;
        if (freenetAvg > 0 && klarmobilAvg > 0) {
          overallNCR = (freenetAvg + klarmobilAvg) / 2;
        } else if (freenetAvg > 0) {
          overallNCR = freenetAvg;
        } else if (klarmobilAvg > 0) {
          overallNCR = klarmobilAvg;
        }
        
        return {
          agent_id: agent.id,
          agent_name: agent.name,
          agent_email: agent.email,
          ncr_average: overallNCR,
          position: 0,
          is_disqualified: false,
          trend: Math.random() > 0.5 ? 'up' : 'down'
        };
      });

      // Sort by NCR and assign positions
      rankingsData.sort((a, b) => b.ncr_average - a.ncr_average);
      rankingsData.forEach((ranking, index) => {
        ranking.position = index + 1;
      });

      setRankings(rankingsData);

      // Fetch teamleader messages for this project
      const { data: messagesData } = await supabase
        .from('notifications')
        .select('id, agent_id, title, message, created_by_name, created_at')
        .in('agent_id', agentIds)
        .eq('type', 'message_from_teamleader')
        .order('created_at', { ascending: false })
        .limit(50);

      // Get agent names
      const messagesList: TeamleaderMessage[] = (messagesData || []).map(msg => {
        const agent = teamAgentsList.find(a => a.id === msg.agent_id);
        return {
          id: msg.id,
          agent_id: msg.agent_id,
          agent_name: agent?.name || 'Unbekannt',
          title: msg.title,
          message: msg.message,
          created_by_name: msg.created_by_name,
          created_at: msg.created_at
        };
      });

      setMessages(messagesList);
    } catch (error) {
      console.error('Error fetching project data:', error);
      toast({
        title: "Fehler",
        description: "Projektdaten konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setTeamLoading(false);
    }
  };

  const getRankColor = (position: number) => {
    if (position === 1) return "text-yellow-600";
    if (position === 2) return "text-gray-600";
    if (position === 3) return "text-amber-600";
    return "text-muted-foreground";
  };

  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`;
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

  if (selectedAgent) {
    return (
      <DashboardLayout>
        <AgentDetailView
          agentId={selectedAgent}
          agentName={teamAgents.find(agent => agent.id === selectedAgent)?.name}
          selectedMonth={selectedMonth}
          onBack={() => setSelectedAgent(null)}
        />
      </DashboardLayout>
    );
  }

  if (selectedProject) {
    return (
      <DashboardLayout>
        <div className="space-y-4 sm:space-y-6">
          {/* Header with back button */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedProject(null)}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Zurück
              </Button>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{selectedProject.name}</h1>
                <p className="text-muted-foreground">{selectedProject.description}</p>
              </div>
            </div>
            
            {/* Month Selection */}
            <Select
              value={format(selectedMonth, 'yyyy-MM')}
              onValueChange={(value) => {
                const option = monthOptions.find(opt => opt.value === value);
                if (option) setSelectedMonth(option.date);
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Tabs defaultValue="team" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="team" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Team Übersicht
              </TabsTrigger>
              <TabsTrigger value="ranking" className="flex items-center gap-2">
                <Trophy className="h-4 w-4" />
                Ranking
              </TabsTrigger>
              <TabsTrigger value="messages" className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                Nachrichten ({messages.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="team" className="space-y-4">
              {teamLoading ? (
                <div className="flex items-center justify-center h-96">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Team Mitglieder - {format(selectedMonth, 'MMMM yyyy')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {teamAgents.length === 0 ? (
                      <div className="text-center py-8">
                        <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                        <h3 className="text-lg font-semibold mb-2">Keine Team-Mitglieder gefunden</h3>
                        <p className="text-muted-foreground">
                          Diesem Projekt sind keine Agenten zugewiesen.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Agent</TableHead>
                              <TableHead className="text-center">Calls Klarmobil</TableHead>
                              <TableHead className="text-center">Calls Freenet</TableHead>
                              <TableHead className="text-center">Netto-Sales Klarmobil</TableHead>
                              <TableHead className="text-center">Netto-Sales Freenet</TableHead>
                              <TableHead className="text-center">Gesamt Netto-Sales</TableHead>
                              <TableHead className="text-center">Plus/Minus Stunden</TableHead>
                              <TableHead className="text-center">Urlaubstage</TableHead>
                              <TableHead className="text-center">Details</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {teamAgents.map(agent => (
                              <TableRow key={agent.id}>
                                <TableCell>
                                  <div>
                                    <div className="font-medium">{agent.name}</div>
                                    <div className="text-sm text-muted-foreground">{agent.email}</div>
                                  </div>
                                </TableCell>
                                <TableCell className="text-center">{agent.klarmobil_calls.toLocaleString()}</TableCell>
                                <TableCell className="text-center">{agent.freenet_calls.toLocaleString()}</TableCell>
                                <TableCell className="text-center">
                                  <span className="text-klarmobil font-semibold">{agent.klarmobil_netto_sales}</span>
                                </TableCell>
                                <TableCell className="text-center">
                                  <span className="text-green-600 font-semibold">{agent.freenet_netto_sales}</span>
                                </TableCell>
                                <TableCell className="text-center">
                                  <span className="font-bold">{agent.total_netto_sales}</span>
                                </TableCell>
                                <TableCell className="text-center">
                                  <Badge variant={agent.plus_minus_hours >= 0 ? "default" : "destructive"}>
                                    {agent.plus_minus_hours >= 0 ? '+' : ''}{agent.plus_minus_hours}h
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-center">{agent.remaining_vacation_days}</TableCell>
                                <TableCell className="text-center">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setSelectedAgent(agent.id)}
                                    className="flex items-center gap-1"
                                  >
                                    <Eye className="h-4 w-4" />
                                    Details
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="ranking" className="space-y-4">
              {teamLoading ? (
                <div className="flex items-center justify-center h-96">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Trophy className="h-5 w-5" />
                      Ranking - {format(selectedMonth, 'MMMM yyyy')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {rankings.length === 0 ? (
                      <div className="text-center py-8">
                        <Trophy className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                        <h3 className="text-lg font-semibold mb-2">Keine Ranking-Daten verfügbar</h3>
                        <p className="text-muted-foreground">
                          Für diesen Zeitraum sind keine Verkaufsdaten vorhanden.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {rankings.map((agent) => (
                          <div
                            key={agent.agent_id}
                            className="p-4 rounded-lg border bg-card hover:bg-accent/30 border-border transition-all duration-200"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-4">
                                <div className={`flex items-center gap-2 min-w-[60px] ${getRankColor(agent.position)}`}>
                                  {agent.position <= 3 && <Trophy className="h-4 w-4" />}
                                  <span className="text-lg font-bold">#{agent.position}</span>
                                </div>
                                <div>
                                  <div className="font-semibold">{agent.agent_name}</div>
                                  <div className="text-sm text-muted-foreground">{agent.agent_email}</div>
                                </div>
                              </div>
                              <div className="text-center">
                                <div className="text-xl font-bold">{formatPercentage(agent.ncr_average)}</div>
                                <div className="text-sm text-muted-foreground">NCR</div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="messages" className="space-y-4">
              {teamLoading ? (
                <div className="flex items-center justify-center h-96">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageSquare className="h-5 w-5" />
                      Teamleiter Nachrichten
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {messages.length === 0 ? (
                      <div className="text-center py-8">
                        <MessageSquare className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                        <h3 className="text-lg font-semibold mb-2">Keine Nachrichten</h3>
                        <p className="text-muted-foreground">
                          Keine Nachrichten von Teamleitern gefunden.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Datum & Zeit</TableHead>
                              <TableHead>Teamleiter</TableHead>
                              <TableHead>Empfänger</TableHead>
                              <TableHead>Nachricht</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {messages.map(message => (
                              <TableRow key={message.id}>
                                <TableCell>
                                  <div className="font-medium">
                                    {format(new Date(message.created_at), 'dd.MM.yyyy')}
                                  </div>
                                  <div className="text-sm text-muted-foreground">
                                    {format(new Date(message.created_at), 'HH:mm')} Uhr
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                                    {message.created_by_name}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <div className="font-medium">{message.agent_name}</div>
                                    <Badge variant="secondary" className="text-xs">
                                      Agent
                                    </Badge>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <div className="max-w-md">
                                    <p className="text-sm whitespace-pre-wrap line-clamp-3">{message.message}</p>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Projekt Übersicht</h1>
        <p className="text-muted-foreground">
          Wählen Sie ein Projekt aus, um die Team- und Ranking-Daten einzusehen.
        </p>

        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {projects.map(project => (
            <Card
              key={project.id}
              className="cursor-pointer hover:shadow-md transition-all duration-200 hover:border-primary/20"
              onClick={() => setSelectedProject(project)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <Briefcase className="h-8 w-8 text-primary" />
                  <Badge variant="outline" className="text-xs">
                    {format(new Date(project.created_at), 'MMM yyyy')}
                  </Badge>
                </div>
                <CardTitle className="text-lg">{project.name}</CardTitle>
                {project.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {project.description}
                  </p>
                )}
              </CardHeader>
              <CardContent className="pt-0">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-1">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <span>{project.agent_count} Agenten</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Trophy className="h-4 w-4 text-muted-foreground" />
                    <span>{project.teamleader_count} Teamleiter</span>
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
              <p className="text-muted-foreground">
                Es sind noch keine Projekte angelegt.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}