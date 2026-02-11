import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Users, UserCheck, UserX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";

interface Agent {
  id: string;
  name: string;
  email: string;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  agents: Agent[];
}

export default function TeamManagement() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProjects();
  }, [user]);

  const fetchProjects = async () => {
    if (!user?.id) return;

    try {
      setLoading(true);

      // Get current user
      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!currentUser) throw new Error('User not found');

      // Get teamleader's projects
      const { data: teamleaderProjects } = await supabase
        .from('project_teamleaders')
        .select('project_id, projects(*)')
        .eq('teamleader_id', currentUser.id);

      if (!teamleaderProjects) {
        setProjects([]);
        return;
      }

      // For each project, get the agents using our new RPC function
      const { data: teamAgents, error: agentsError } = await supabase
        .rpc('get_agents_for_teamleader');

      if (agentsError) throw agentsError;

      // Group agents by project
      const agentsByProject = new Map();
      
      // Get project assignments for the agents
      const projectIds = teamleaderProjects.map(tp => tp.project_id);
      if (projectIds.length > 0 && teamAgents) {
        const agentIds = teamAgents.map(agent => agent.agent_id);
        
        const { data: projectAgents } = await supabase
          .from('project_agents')
          .select('project_id, agent_id')
          .in('project_id', projectIds)
          .in('agent_id', agentIds);

        // Group agents by project
        projectAgents?.forEach(pa => {
          if (!agentsByProject.has(pa.project_id)) {
            agentsByProject.set(pa.project_id, []);
          }
          const agent = teamAgents.find(a => a.agent_id === pa.agent_id);
          if (agent) {
            agentsByProject.get(pa.project_id).push({
              id: agent.agent_id,
              name: agent.agent_name,
              email: agent.agent_email
            });
          }
        });
      }

      // Map projects with their agents
      const projectsWithAgents = teamleaderProjects.map(tp => ({
        ...tp.projects,
        agents: agentsByProject.get(tp.project_id) || []
      }));

      setProjects(projectsWithAgents.filter(Boolean));
    } catch (error) {
      console.error('Error fetching projects:', error);
      toast({
        title: "Fehler",
        description: "Projekte konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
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
      <div className="space-y-6">
        <AgentPageHeader
          title="Team Management"
          subtitle="Verwalte deine Team-Mitglieder und Projekte"
          icon={Users}
        />

        <div className="grid gap-6">
          {projects.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">Keine Projekte zugewiesen</h3>
                <p className="text-muted-foreground text-center">
                  Sie sind derzeit keinem Projekt als Teamleiter zugewiesen.
                </p>
              </CardContent>
            </Card>
          ) : (
            projects.map((project) => (
              <Card key={project.id}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-5 w-5" />
                    {project.name}
                  </CardTitle>
                  {project.description && (
                    <p className="text-sm text-muted-foreground">{project.description}</p>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Team Mitglieder</h3>
                      <Badge variant="outline">
                        {project.agents.length} Agenten
                      </Badge>
                    </div>

                    {project.agents.length === 0 ? (
                      <div className="text-center py-8">
                        <UserX className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                        <p className="text-muted-foreground">
                          Keine Agenten in diesem Projekt zugewiesen
                        </p>
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>E-Mail</TableHead>
                            <TableHead>Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {project.agents.map((agent) => (
                            <TableRow key={agent.id}>
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-2">
                                  <UserCheck className="h-4 w-4 text-green-600" />
                                  {agent.name}
                                </div>
                              </TableCell>
                              <TableCell>{agent.email}</TableCell>
                              <TableCell>
                                <Badge variant="default">Aktiv</Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}