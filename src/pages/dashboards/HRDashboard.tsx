import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Users, 
  UserCheck, 
  Calendar,
  TrendingUp,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  Briefcase
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

export default function HRDashboard() {
  const [stats, setStats] = useState({
    totalAgents: 0,
    totalTeamleaders: 0,
    pendingVacations: 0,
    totalTeams: 0
  });
  const [pendingVacations, setPendingVacations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      // Fetch user statistics
      const { data: users } = await supabase
        .from('users')
        .select('role');
      
      const agents = users?.filter(p => p.role === 'AGENT').length || 0;
      const teamleaders = users?.filter(p => p.role === 'TEAMLEADER').length || 0;

      // Fetch project count instead of teams
      const { data: projects } = await supabase
        .from('projects')
        .select('id');

      // Fetch pending vacations with user names and their projects
      const { data: vacations } = await supabase
        .from('vacations')
        .select(`
          *,
          users!inner(
            name,
            project_agents!inner(
              projects(name)
            )
          )
        `)
        .eq('status', 'requested');

      setStats({
        totalAgents: agents,
        totalTeamleaders: teamleaders,
        pendingVacations: vacations?.length || 0,
        totalTeams: projects?.length || 0
      });

      setPendingVacations(vacations || []);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVacationDecision = async (vacationId: string, status: 'approved' | 'rejected') => {
    try {
      const { error } = await supabase
        .from('vacations')
        .update({ status })
        .eq('id', vacationId);

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: `Urlaubsantrag wurde ${status === 'approved' ? 'genehmigt' : 'abgelehnt'}`,
      });

      fetchDashboardData();
    } catch (error) {
      console.error('Error updating vacation:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsantrag konnte nicht aktualisiert werden",
        variant: "destructive",
      });
    }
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
      <div className="space-y-4 md:space-y-6 p-4 md:p-0">
        {/* Welcome Header */}
        <div className="bg-gradient-primary rounded-lg p-4 md:p-6 text-white">
          <h1 className="text-xl md:text-2xl font-bold mb-2">HR Dashboard</h1>
          <p className="text-white/80 text-sm md:text-base">Übersicht über alle Teams und Mitarbeiter</p>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
          <DashboardCard
            title="Gesamte Agenten"
            value={stats.totalAgents}
            description="Aktive Agenten"
            icon={<Users className="h-4 w-4" />}
            variant="default"
          />
          <DashboardCard
            title="Teamleiter"
            value={stats.totalTeamleaders}
            description="Aktive Teamleiter"
            icon={<UserCheck className="h-4 w-4" />}
            variant="default"
          />
          <DashboardCard
            title="Teams"
            value={stats.totalTeams}
            description="Anzahl Teams"
            icon={<TrendingUp className="h-4 w-4" />}
            variant="default"
          />
          <DashboardCard
            title="Offene Anträge"
            value={stats.pendingVacations}
            description="Urlaubsanträge"
            icon={<Calendar className="h-4 w-4" />}
            variant={stats.pendingVacations > 0 ? "warning" : "success"}
          />
        </div>

        {/* Pending Vacation Requests */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Clock className="h-5 w-5" />
              <span>Offene Urlaubsanträge</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 md:p-6">
            {pendingVacations.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">
                Keine offenen Urlaubsanträge
              </p>
            ) : (
              <div className="space-y-4">
                {pendingVacations.map((vacation: any) => (
                  <div key={vacation.id} className="border rounded-lg p-4 space-y-3">
                    {/* Agent Info */}
                    <div className="space-y-2">
                      <div className="flex flex-col space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-semibold text-base">{vacation.users.name}</h4>
                          {vacation.users.project_agents?.[0]?.projects?.name && (
                            <Badge variant="secondary" className="text-xs">
                              <Briefcase className="h-3 w-3 mr-1" />
                              {vacation.users.project_agents[0].projects.name}
                            </Badge>
                          )}
                        </div>
                        <Badge variant="outline" className="text-sm w-fit">
                          <Calendar className="h-3 w-3 mr-1" />
                          {new Date(vacation.start_date).toLocaleDateString('de-DE')} - {new Date(vacation.end_date).toLocaleDateString('de-DE')}
                        </Badge>
                      </div>
                      {vacation.reason && (
                        <p className="text-sm text-muted-foreground bg-gray-50 dark:bg-gray-800 p-2 rounded">{vacation.reason}</p>
                      )}
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <Button
                        size="sm"
                        onClick={() => handleVacationDecision(vacation.id, 'approved')}
                        className="bg-green-600 hover:bg-green-700 text-white flex-1"
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Genehmigen
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleVacationDecision(vacation.id, 'rejected')}
                        className="flex-1"
                      >
                        <XCircle className="h-4 w-4 mr-2" />
                        Ablehnen
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          <Card>
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="flex items-center space-x-2 text-base md:text-lg">
                <Users className="h-4 w-4 md:h-5 md:w-5" />
                <span>Mitarbeiterverwaltung</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 md:p-6">
              <p className="text-sm text-muted-foreground mb-4">
                Verwalten Sie alle Teamleiter und Agenten
              </p>
              <Button className="w-full" asChild>
                <a href="/hr-management">
                  <Users className="h-4 w-4 mr-2" />
                  Mitarbeiter verwalten
                </a>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="flex items-center space-x-2 text-base md:text-lg">
                <Briefcase className="h-4 w-4 md:h-5 md:w-5" />
                <span>Projekt Übersicht</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 md:p-6">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Alle Projekte und Teams im Überblick verwalten
                </p>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Aktive Projekte</span>
                  <span className="font-semibold text-foreground">{stats.totalTeams}</span>
                </div>
                <Button asChild className="w-full">
                  <a href="/project-overview">
                    <Briefcase className="h-4 w-4 mr-2" />
                    Projekt Übersicht öffnen
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="md:col-span-2 lg:col-span-1">
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="flex items-center space-x-2 text-base md:text-lg">
                <Calendar className="h-4 w-4 md:h-5 md:w-5" />
                <span>Urlaubsübersicht</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 md:p-6">
              <p className="text-sm text-muted-foreground mb-4">
                Alle Urlaubsanträge im Überblick
              </p>
              <Button className="w-full" variant="outline" asChild>
                <a href="/vacation-requests">
                  <Calendar className="h-4 w-4 mr-2" />
                  Urlaub verwalten
                </a>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}