import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, ArrowLeft, Calendar, CheckCircle2, XCircle, Clock, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { VacationYearCalendar } from "@/components/wmf/VacationYearCalendar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface Project {
  id: string;
  name: string;
  description?: string;
}

interface VacationRequest {
  id: string;
  agent_id: string;
  start_date: string;
  end_date: string;
  reason?: string;
  status: 'requested' | 'approved' | 'rejected';
  wmf_feedback?: string;
  agent_name: string;
  agent_email: string;
}

export default function VacationManagement() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [vacationRequests, setVacationRequests] = useState<VacationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<VacationRequest | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject'>('approve');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (projectId) {
      fetchData();
    }
  }, [projectId]);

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

      // Fetch vacation requests
      const { data: vacationsData, error: vacationsError } = await supabase
        .from('vacations')
        .select(`
          *,
          users!inner (
            id,
            name,
            email
          )
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (vacationsError) throw vacationsError;

      const requestsList = vacationsData?.map(vac => ({
        id: vac.id,
        agent_id: vac.agent_id,
        start_date: vac.start_date,
        end_date: vac.end_date,
        reason: vac.reason,
        status: vac.status as 'requested' | 'approved' | 'rejected',
        wmf_feedback: vac.wmf_feedback,
        agent_name: (vac.users as any).name,
        agent_email: (vac.users as any).email
      })) || [];

      setVacationRequests(requestsList);
    } catch (error) {
      console.error('Error fetching vacation requests:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (request: VacationRequest, action: 'approve' | 'reject') => {
    setSelectedRequest(request);
    setActionType(action);
    setFeedback('');
    setDialogOpen(true);
  };

  const handleDecision = async () => {
    if (!selectedRequest) return;

    try {
      const { error } = await supabase
        .from('vacations')
        .update({
          status: actionType === 'approve' ? 'approved' : 'rejected',
          wmf_feedback: feedback.trim() || null
        })
        .eq('id', selectedRequest.id);

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: `Urlaubsantrag wurde ${actionType === 'approve' ? 'genehmigt' : 'abgelehnt'}.`
      });

      setDialogOpen(false);
      setSelectedRequest(null);
      setFeedback('');
      fetchData();
    } catch (error) {
      console.error('Error updating vacation request:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsantrag konnte nicht aktualisiert werden.",
        variant: "destructive"
      });
    }
  };

  const calculateDays = (startDate: string, endDate: string) => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Genehmigt
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="destructive">
            <XCircle className="h-3 w-3 mr-1" />
            Abgelehnt
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary">
            <Clock className="h-3 w-3 mr-1" />
            Ausstehend
          </Badge>
        );
    }
  };

  const pendingRequests = vacationRequests.filter(r => r.status === 'requested');
  const processedRequests = vacationRequests.filter(r => r.status !== 'requested');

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
            <h1 className="text-3xl font-bold tracking-tight">Urlaubsanträge</h1>
            <p className="text-muted-foreground mt-2">
              {project?.name} - Urlaubsanträge verwalten
            </p>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Ausstehend</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-orange-600">
                {pendingRequests.length}
              </div>
              <p className="text-xs text-muted-foreground">Zu bearbeiten</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Genehmigt</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600">
                {vacationRequests.filter(r => r.status === 'approved').length}
              </div>
              <p className="text-xs text-muted-foreground">Anträge</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Abgelehnt</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-red-600">
                {vacationRequests.filter(r => r.status === 'rejected').length}
              </div>
              <p className="text-xs text-muted-foreground">Anträge</p>
            </CardContent>
          </Card>
        </div>

        {/* Tabs for Calendar and List View */}
        <Tabs defaultValue="calendar" className="w-full">
          <TabsList className="grid w-full grid-cols-2 max-w-md">
            <TabsTrigger value="calendar" className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" />
              Jahreskalender
            </TabsTrigger>
            <TabsTrigger value="list" className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Listenansicht
            </TabsTrigger>
          </TabsList>
          
          <TabsContent value="calendar" className="mt-4">
            <VacationYearCalendar vacationRequests={vacationRequests} />
          </TabsContent>
          
          <TabsContent value="list" className="mt-4 space-y-4">
            {/* Pending Requests */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-orange-600" />
                  Ausstehende Anträge
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {pendingRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex items-center justify-between p-4 rounded-lg border hover:shadow-md transition-all"
                    >
                      <div className="flex items-center gap-4 flex-1">
                        <Calendar className="h-5 w-5 text-orange-600" />
                        <div className="flex-1">
                          <div className="font-semibold">{request.agent_name}</div>
                          <div className="text-sm text-muted-foreground">
                            {format(new Date(request.start_date), 'dd.MM.yyyy', { locale: de })} - {format(new Date(request.end_date), 'dd.MM.yyyy', { locale: de })}
                            <span className="ml-2">({calculateDays(request.start_date, request.end_date)} Tage)</span>
                          </div>
                          {request.reason && (
                            <div className="text-sm text-muted-foreground mt-1">
                              Grund: {request.reason}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {getStatusBadge(request.status)}
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => handleOpenDialog(request, 'approve')}
                          className="bg-green-600 hover:bg-green-700"
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Genehmigen
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleOpenDialog(request, 'reject')}
                        >
                          <XCircle className="h-4 w-4 mr-1" />
                          Ablehnen
                        </Button>
                      </div>
                    </div>
                  ))}

                  {pendingRequests.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <Users className="h-12 w-12 mx-auto mb-2" />
                      <p>Keine ausstehenden Urlaubsanträge.</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Processed Requests */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5" />
                  Bearbeitete Anträge
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {processedRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex items-center justify-between p-4 rounded-lg border"
                    >
                      <div className="flex items-center gap-4 flex-1">
                        <Calendar className="h-5 w-5" />
                        <div className="flex-1">
                          <div className="font-semibold">{request.agent_name}</div>
                          <div className="text-sm text-muted-foreground">
                            {format(new Date(request.start_date), 'dd.MM.yyyy', { locale: de })} - {format(new Date(request.end_date), 'dd.MM.yyyy', { locale: de })}
                            <span className="ml-2">({calculateDays(request.start_date, request.end_date)} Tage)</span>
                          </div>
                          {request.reason && (
                            <div className="text-sm text-muted-foreground mt-1">
                              Grund: {request.reason}
                            </div>
                          )}
                          {request.wmf_feedback && (
                            <div className="text-sm text-muted-foreground mt-1">
                              WMF Rückmeldung: {request.wmf_feedback}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {getStatusBadge(request.status)}
                      </div>
                    </div>
                  ))}

                  {processedRequests.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <Users className="h-12 w-12 mx-auto mb-2" />
                      <p>Keine bearbeiteten Anträge.</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Decision Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {actionType === 'approve' ? 'Urlaubsantrag genehmigen' : 'Urlaubsantrag ablehnen'}
              </DialogTitle>
            </DialogHeader>
            {selectedRequest && (
              <div className="space-y-4 mt-4">
                <div className="p-4 bg-muted rounded-lg">
                  <div className="font-semibold">{selectedRequest.agent_name}</div>
                  <div className="text-sm text-muted-foreground">
                    {format(new Date(selectedRequest.start_date), 'dd.MM.yyyy', { locale: de })} - {format(new Date(selectedRequest.end_date), 'dd.MM.yyyy', { locale: de })}
                  </div>
                  <div className="text-sm mt-1">
                    {calculateDays(selectedRequest.start_date, selectedRequest.end_date)} Tage
                  </div>
                  {selectedRequest.reason && (
                    <div className="text-sm text-muted-foreground mt-2">
                      Grund: {selectedRequest.reason}
                    </div>
                  )}
                </div>

                <div>
                  <Label>Rückmeldung (optional)</Label>
                  <Textarea
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Optional: Begründung für die Entscheidung..."
                    className="mt-1"
                  />
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Abbrechen
              </Button>
              <Button
                onClick={handleDecision}
                className={actionType === 'approve' ? 'bg-green-600 hover:bg-green-700' : ''}
                variant={actionType === 'approve' ? 'default' : 'destructive'}
              >
                {actionType === 'approve' ? 'Genehmigen' : 'Ablehnen'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
