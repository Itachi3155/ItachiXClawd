import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, ArrowLeft, AlertTriangle, Calendar, CheckCircle2, XCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { SickDayYearCalendar } from "@/components/wmf/SickDayYearCalendar";

interface Project {
  id: string;
  name: string;
  description?: string;
}

interface Agent {
  id: string;
  name: string;
  email: string;
}

interface SickDay {
  id: string;
  agent_id: string;
  date: string;
  reason?: string;
  agent_name: string;
}

interface SickRequest {
  id: string;
  agent_id: string;
  date: string;
  reason: string | null;
  status: string;
  wmf_feedback: string | null;
  created_at: string;
  agent_name: string;
}

export default function Absences() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [sickDays, setSickDays] = useState<SickDay[]>([]);
  const [sickRequests, setSickRequests] = useState<SickRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<string>('');
  const [sickDate, setSickDate] = useState(new Date().toISOString().split('T')[0]);
  const [reason, setReason] = useState('');
  
  // For rejection dialog
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<SickRequest | null>(null);
  const [historyAgentId, setHistoryAgentId] = useState<string>('');
  const [allAgentSickDays, setAllAgentSickDays] = useState<SickDay[]>([]);
  const [allAgentSickRequests, setAllAgentSickRequests] = useState<SickRequest[]>([]);
  const [rejectFeedback, setRejectFeedback] = useState('');

  useEffect(() => {
    if (projectId) {
      fetchData();
    }
  }, [projectId]);

  useEffect(() => {
    if (historyAgentId && projectId) {
      fetchAgentSickHistory(historyAgentId);
    }
  }, [historyAgentId]);

  const fetchAgentSickHistory = async (agentId: string) => {
    try {
      const [sickRes, reqRes] = await Promise.all([
        supabase
          .from('sick_days')
          .select('*')
          .eq('agent_id', agentId)
          .order('date', { ascending: false }),
        supabase
          .from('sick_requests')
          .select('*')
          .eq('agent_id', agentId)
          .eq('project_id', projectId!)
          .order('date', { ascending: false })
      ]);

      if (sickRes.error) throw sickRes.error;
      if (reqRes.error) throw reqRes.error;

      const agent = agents.find(a => a.id === agentId);
      setAllAgentSickDays(sickRes.data?.map(sd => ({ ...sd, agent_name: agent?.name || 'Unbekannt' })) || []);
      setAllAgentSickRequests(reqRes.data?.map(r => ({ ...r, agent_name: agent?.name || 'Unbekannt' })) || []);
    } catch (error) {
      console.error('Error fetching agent sick history:', error);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      
      // Fetch project
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('id, name, description')
        .eq('id', projectId)
        .single();
      
      if (projectError) throw projectError;
      setProject(projectData);

      // Fetch agents
      const { data: projectAgents, error: agentsError } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner (
            id,
            name,
            email
          )
        `)
        .eq('project_id', projectId);

      if (agentsError) throw agentsError;

      const agentsList = projectAgents?.map(pa => ({
        id: (pa.users as any).id,
        name: (pa.users as any).name,
        email: (pa.users as any).email
      })) || [];

      setAgents(agentsList);

      // Fetch sick days for current month
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      const endOfMonth = new Date();
      endOfMonth.setMonth(endOfMonth.getMonth() + 1);
      endOfMonth.setDate(0);

      const { data: sickData, error: sickError } = await supabase
        .from('sick_days')
        .select('*')
        .in('agent_id', agentsList.map(a => a.id))
        .gte('date', startOfMonth.toISOString().split('T')[0])
        .lte('date', endOfMonth.toISOString().split('T')[0])
        .order('date', { ascending: false });

      if (sickError) throw sickError;

      const sickDaysList = sickData?.map(sd => {
        const agent = agentsList.find(a => a.id === sd.agent_id);
        return {
          ...sd,
          agent_name: agent?.name || 'Unbekannt'
        };
      }) || [];

      setSickDays(sickDaysList);

      // Fetch pending sick requests
      const { data: requestsData, error: requestsError } = await supabase
        .from('sick_requests')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (requestsError) throw requestsError;

      const requestsList = requestsData?.map(req => {
        const agent = agentsList.find(a => a.id === req.agent_id);
        return {
          ...req,
          agent_name: agent?.name || 'Unbekannt'
        };
      }) || [];

      setSickRequests(requestsList);
    } catch (error) {
      console.error('Error fetching absences:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleMarkSick = async () => {
    if (!selectedAgent || !sickDate) {
      toast({
        title: "Fehler",
        description: "Bitte wählen Sie einen Agenten und ein Datum.",
        variant: "destructive"
      });
      return;
    }

    try {
      const { error } = await supabase.rpc('mark_agent_sick', {
        p_agent_id: selectedAgent,
        p_date: sickDate,
        p_reason: reason || null
      });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Krankmeldung wurde eingetragen."
      });

      setDialogOpen(false);
      setSelectedAgent('');
      setSickDate(new Date().toISOString().split('T')[0]);
      setReason('');
      fetchData();
    } catch (error) {
      console.error('Error marking sick:', error);
      toast({
        title: "Fehler",
        description: "Krankmeldung konnte nicht eingetragen werden.",
        variant: "destructive"
      });
    }
  };

  const handleRemoveSick = async (sickDayId: string, agentId: string, date: string) => {
    try {
      const { error } = await supabase.rpc('unmark_agent_sick', {
        p_agent_id: agentId,
        p_date: date
      });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Krankmeldung wurde entfernt."
      });

      fetchData();
    } catch (error) {
      console.error('Error removing sick day:', error);
      toast({
        title: "Fehler",
        description: "Krankmeldung konnte nicht entfernt werden.",
        variant: "destructive"
      });
    }
  };

  const handleApproveRequest = async (request: SickRequest) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: wmfUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!wmfUser) throw new Error('WMF user not found');

      // Update request status
      const { error: updateError } = await supabase
        .from('sick_requests')
        .update({
          status: 'approved',
          approved_by: wmfUser.id,
          approved_at: new Date().toISOString()
        })
        .eq('id', request.id);

      if (updateError) throw updateError;

      // Create sick_days entry
      const { error: sickError } = await supabase.rpc('mark_agent_sick', {
        p_agent_id: request.agent_id,
        p_date: request.date,
        p_reason: request.reason || null
      });

      if (sickError) throw sickError;

      toast({
        title: "Genehmigt",
        description: "Krankmeldung wurde genehmigt und eingetragen."
      });

      fetchData();
    } catch (error) {
      console.error('Error approving request:', error);
      toast({
        title: "Fehler",
        description: "Krankmeldung konnte nicht genehmigt werden.",
        variant: "destructive"
      });
    }
  };

  const handleRejectRequest = async () => {
    if (!selectedRequest) return;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: wmfUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!wmfUser) throw new Error('WMF user not found');

      const { error } = await supabase
        .from('sick_requests')
        .update({
          status: 'rejected',
          wmf_feedback: rejectFeedback || null,
          approved_by: wmfUser.id,
          approved_at: new Date().toISOString()
        })
        .eq('id', selectedRequest.id);

      if (error) throw error;

      toast({
        title: "Abgelehnt",
        description: "Krankmeldung wurde abgelehnt."
      });

      setRejectDialogOpen(false);
      setSelectedRequest(null);
      setRejectFeedback('');
      fetchData();
    } catch (error) {
      console.error('Error rejecting request:', error);
      toast({
        title: "Fehler",
        description: "Krankmeldung konnte nicht abgelehnt werden.",
        variant: "destructive"
      });
    }
  };

  const pendingRequests = sickRequests.filter(req => req.status === 'pending');
  const processedRequests = sickRequests.filter(req => req.status !== 'pending');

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
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(`/wmf/project/${projectId}`)}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold tracking-tight">Krankmeldungen</h1>
            <p className="text-muted-foreground mt-2">
              {project?.name} - Abwesenheiten verwalten
            </p>
          </div>
          <Button onClick={() => setDialogOpen(true)}>
            <AlertTriangle className="h-4 w-4 mr-2" />
            Krankmeldung eintragen
          </Button>
        </div>

        {/* Statistics */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Offene Anfragen</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-orange-600">
                {pendingRequests.length}
              </div>
              <p className="text-xs text-muted-foreground">Warten auf Bestätigung</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Heute krank</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-red-600">
                {sickDays.filter(sd => sd.date === new Date().toISOString().split('T')[0]).length}
              </div>
              <p className="text-xs text-muted-foreground">Agenten</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Diesen Monat</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-orange-600">
                {sickDays.length}
              </div>
              <p className="text-xs text-muted-foreground">Krankmeldungen</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Betroffene Agenten</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">
                {new Set(sickDays.map(sd => sd.agent_id)).size}
              </div>
              <p className="text-xs text-muted-foreground">Verschiedene Agenten</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="requests" className="space-y-4">
          <TabsList>
            <TabsTrigger value="requests" className="relative">
              Offene Anfragen
              {pendingRequests.length > 0 && (
                <Badge variant="destructive" className="ml-2 h-5 w-5 p-0 flex items-center justify-center text-xs">
                  {pendingRequests.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="confirmed">Bestätigte Krankmeldungen</TabsTrigger>
            <TabsTrigger value="history">Verlauf</TabsTrigger>
          </TabsList>

          <TabsContent value="requests">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-orange-500" />
                  Offene Krankmeldungsanfragen
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {pendingRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex items-center justify-between p-4 rounded-lg border hover:shadow-md transition-all bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800"
                    >
                      <div className="flex items-center gap-4">
                        <Clock className="h-5 w-5 text-orange-600" />
                        <div>
                          <div className="font-semibold">{request.agent_name}</div>
                          <div className="text-sm text-muted-foreground">
                            {format(new Date(request.date), 'EEEE, dd.MM.yyyy', { locale: de })}
                          </div>
                          {request.reason && (
                            <div className="text-sm text-muted-foreground mt-1">
                              Grund: {request.reason}
                            </div>
                          )}
                          <div className="text-xs text-muted-foreground mt-1">
                            Eingereicht: {format(new Date(request.created_at), 'dd.MM.yyyy HH:mm', { locale: de })}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-green-600 border-green-600 hover:bg-green-50"
                          onClick={() => handleApproveRequest(request)}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Genehmigen
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600 border-red-600 hover:bg-red-50"
                          onClick={() => {
                            setSelectedRequest(request);
                            setRejectDialogOpen(true);
                          }}
                        >
                          <XCircle className="h-4 w-4 mr-1" />
                          Ablehnen
                        </Button>
                      </div>
                    </div>
                  ))}

                  {pendingRequests.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <CheckCircle2 className="h-12 w-12 mx-auto mb-2 text-green-500" />
                      <p>Keine offenen Anfragen vorhanden.</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="confirmed">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Bestätigte Krankmeldungen (Aktueller Monat)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {sickDays.map((sd) => (
                    <div
                      key={sd.id}
                      className="flex items-center justify-between p-4 rounded-lg border hover:shadow-md transition-all"
                    >
                      <div className="flex items-center gap-4">
                        <AlertTriangle className="h-5 w-5 text-red-600" />
                        <div>
                          <div className="font-semibold">{sd.agent_name}</div>
                          <div className="text-sm text-muted-foreground">
                            {format(new Date(sd.date), 'EEEE, dd.MM.yyyy', { locale: de })}
                          </div>
                          {sd.reason && (
                            <div className="text-sm text-muted-foreground mt-1">
                              Grund: {sd.reason}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge variant="destructive">Krank</Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveSick(sd.id, sd.agent_id, sd.date)}
                        >
                          Entfernen
                        </Button>
                      </div>
                    </div>
                  ))}

                  {sickDays.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <Users className="h-12 w-12 mx-auto mb-2" />
                      <p>Keine Krankmeldungen für diesen Monat.</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history">
            <div className="space-y-4">
              {/* Agent selector */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Mitarbeiter auswählen</CardTitle>
                </CardHeader>
                <CardContent>
                  <Select value={historyAgentId} onValueChange={setHistoryAgentId}>
                    <SelectTrigger className="w-full sm:w-[300px]">
                      <SelectValue placeholder="Mitarbeiter wählen..." />
                    </SelectTrigger>
                    <SelectContent>
                      {agents.map((agent) => (
                        <SelectItem key={agent.id} value={agent.id}>
                          {agent.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              {historyAgentId ? (
                <SickDayYearCalendar
                  sickDays={allAgentSickDays}
                  sickRequests={allAgentSickRequests}
                  agentName={agents.find(a => a.id === historyAgentId)?.name || ''}
                />
              ) : (
                <Card>
                  <CardContent className="py-12">
                    <div className="text-center text-muted-foreground">
                      <Users className="h-12 w-12 mx-auto mb-2" />
                      <p>Bitte wählen Sie einen Mitarbeiter aus, um den Krankmeldungsverlauf anzuzeigen.</p>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {/* Add Sick Day Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Krankmeldung eintragen</DialogTitle>
              <DialogDescription>
                Wählen Sie einen Agenten und das Datum für die Krankmeldung.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div>
                <Label>Agent</Label>
                <select
                  className="w-full mt-1 p-2 border rounded-md bg-background"
                  value={selectedAgent}
                  onChange={(e) => setSelectedAgent(e.target.value)}
                >
                  <option value="">-- Agent wählen --</option>
                  {agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>Datum</Label>
                <Input
                  type="date"
                  value={sickDate}
                  onChange={(e) => setSickDate(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <Label>Grund (optional)</Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="z.B. Grippe, Erkältung..."
                  className="mt-1"
                />
              </div>

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Abbrechen
                </Button>
                <Button onClick={handleMarkSick}>
                  Eintragen
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Reject Dialog */}
        <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Krankmeldung ablehnen</DialogTitle>
              <DialogDescription>
                Geben Sie optional einen Grund für die Ablehnung an.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              {selectedRequest && (
                <div className="p-3 bg-muted rounded-lg">
                  <p className="font-medium">{selectedRequest.agent_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {format(new Date(selectedRequest.date), 'EEEE, dd.MM.yyyy', { locale: de })}
                  </p>
                </div>
              )}

              <div>
                <Label>Feedback (optional)</Label>
                <Textarea
                  value={rejectFeedback}
                  onChange={(e) => setRejectFeedback(e.target.value)}
                  placeholder="Grund für die Ablehnung..."
                  className="mt-1"
                />
              </div>

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => {
                  setRejectDialogOpen(false);
                  setSelectedRequest(null);
                  setRejectFeedback('');
                }}>
                  Abbrechen
                </Button>
                <Button variant="destructive" onClick={handleRejectRequest}>
                  Ablehnen
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
