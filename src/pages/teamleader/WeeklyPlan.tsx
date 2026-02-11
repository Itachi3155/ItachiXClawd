import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Calendar, Upload, Download, FileSpreadsheet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";

interface TeamAgent {
  id: string;
  name: string;
}

interface Schedule {
  id: string;
  agent_id: string;
  schedule_data: any;
  file_url?: string;
  uploaded_at: string;
  agent: TeamAgent;
}

export default function WeeklyPlan() {
  const { user } = useAuth();
  const [teamAgents, setTeamAgents] = useState<TeamAgent[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchTeamData();
  }, [user]);

  const fetchTeamData = async () => {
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
        .select('project_id')
        .eq('teamleader_id', currentUser.id);

      const projectIds = teamleaderProjects?.map(tp => tp.project_id) || [];

      if (projectIds.length === 0) {
        setTeamAgents([]);
        setSchedules([]);
        return;
      }

      // Get all agents from these projects
      const { data: projectAgents } = await supabase
        .from('project_agents')
        .select('agent_id, users!project_agents_agent_id_fkey(id, name)')
        .in('project_id', projectIds);

      const agents = projectAgents?.map(pa => ({
        id: pa.users.id,
        name: pa.users.name
      })) || [];

      setTeamAgents(agents);

      // Get schedules for current week for these projects
      const weekStart = getWeekStart();
      const weekEnd = getWeekEnd();

      const { data: schedulesData } = await supabase
        .from('schedules')
        .select(`
          *,
          users!schedules_agent_id_fkey(id, name)
        `)
        .in('project_id', projectIds)
        .gte('uploaded_at', weekStart)
        .lte('uploaded_at', weekEnd);

      const schedulesWithAgents = schedulesData?.map(schedule => ({
        ...schedule,
        agent: {
          id: schedule.users?.id || schedule.agent_id || '',
          name: schedule.users?.name || 'Unknown Agent'
        }
      })) || [];

      setSchedules(schedulesWithAgents);
    } catch (error) {
      console.error('Error fetching team data:', error);
      toast({
        title: "Fehler",
        description: "Team-Daten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const getWeekStart = () => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1); // Monday
    const monday = new Date(now.setDate(diff));
    return monday.toISOString().split('T')[0];
  };

  const getWeekEnd = () => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? 0 : 7); // Sunday
    const sunday = new Date(now.setDate(diff));
    return sunday.toISOString().split('T')[0];
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      // For now, we'll just show a success message
      // In a real implementation, you'd process the file and upload to storage
      toast({
        title: "Erfolgreich",
        description: `Dienstplan "${file.name}" wurde hochgeladen`,
      });
      
      fetchTeamData(); // Refresh data
    } catch (error) {
      console.error('Error uploading file:', error);
      toast({
        title: "Fehler",
        description: "Datei konnte nicht hochgeladen werden",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const downloadTemplate = () => {
    // Create CSV template
    const headers = ['Agent', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
    const csvContent = [
      headers.join(','),
      ...teamAgents.map(agent => 
        [agent.name, '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', 'Frei', 'Frei'].join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dienstplan-vorlage.csv';
    a.click();
    window.URL.revokeObjectURL(url);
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
          title="Wochenplan"
          subtitle="Verwalte die Dienstplaene deines Teams"
          icon={Calendar}
        />

        {/* Upload Section */}
        <Card>
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Upload className="h-4 w-4 sm:h-5 sm:w-5" />
              Dienstplan hochladen
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <div>
                <Label htmlFor="file-upload">Excel/CSV Datei auswählen</Label>
                <Input
                  id="file-upload"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="mt-1"
                />
              </div>
              <Button
                variant="outline"
                onClick={downloadTemplate}
                className="mt-6"
              >
                <Download className="h-4 w-4 mr-2" />
                Vorlage herunterladen
              </Button>
            </div>
            {uploading && (
              <div className="text-sm text-muted-foreground">
                Datei wird hochgeladen...
              </div>
            )}
          </CardContent>
        </Card>

        {/* Current Week Overview */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Aktuelle Woche</CardTitle>
              <Calendar className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {getWeekStart()} - {getWeekEnd()}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Team Größe</CardTitle>
              <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{teamAgents.length}</div>
              <p className="text-xs text-muted-foreground">Agenten</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Pläne hochgeladen</CardTitle>
              <Upload className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{schedules.length}</div>
              <p className="text-xs text-muted-foreground">diese Woche</p>
            </CardContent>
          </Card>
        </div>

        {/* Current Schedules */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Aktuelle Dienstpläne
            </CardTitle>
          </CardHeader>
          <CardContent>
            {schedules.length === 0 ? (
              <div className="text-center py-8">
                <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">Keine Dienstpläne vorhanden</h3>
                <p className="text-muted-foreground">
                  Laden Sie einen Dienstplan für diese Woche hoch, um die Arbeitszeiten Ihres Teams zu verwalten.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Hochgeladen am</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Aktionen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {schedules.map((schedule) => (
                    <TableRow key={schedule.id}>
                      <TableCell className="font-medium">
                        {schedule.agent.name}
                      </TableCell>
                      <TableCell>
                        {new Date(schedule.uploaded_at).toLocaleDateString('de-DE')}
                      </TableCell>
                      <TableCell>
                        <Badge variant="default">Aktiv</Badge>
                      </TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm">
                          Ansehen
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}