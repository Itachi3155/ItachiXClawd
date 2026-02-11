import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { AlertTriangle, CheckCircle2, Clock, Trash2, XCircle, HeartPulse, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

interface SickRequest {
  id: string;
  date: string;
  reason: string | null;
  status: string;
  wmf_feedback: string | null;
  created_at: string;
}

export default function SickRequest() {
  const { profile } = useAuth();
  const [agent, setAgent] = useState<{ id: string; project_id: string } | null>(null);
  const [sickRequests, setSickRequests] = useState<SickRequest[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>();
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchAgentData();
  }, []);

  const fetchAgentData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get current user data
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!userData) {
        console.error('No user found for current user');
        return;
      }

      // Get agent's project
      const { data: projectData } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', userData.id)
        .single();

      if (!projectData) {
        console.error('No project assigned to agent');
        return;
      }

      setAgent({ id: userData.id, project_id: projectData.project_id });

      // Get sick requests for this agent
      const { data: requestsData } = await supabase
        .from('sick_requests')
        .select('*')
        .eq('agent_id', userData.id)
        .order('created_at', { ascending: false });

      setSickRequests(requestsData || []);
    } catch (error) {
      console.error('Error fetching agent data:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden",
        variant: "destructive"
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !agent) {
      toast({
        title: "Fehler",
        description: "Bitte wählen Sie ein Datum aus",
        variant: "destructive"
      });
      return;
    }

    // Check if date is in the past
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const checkDate = new Date(selectedDate);
    checkDate.setHours(0, 0, 0, 0);

    if (checkDate < today) {
      toast({
        title: "Fehler",
        description: "Das Datum darf nicht in der Vergangenheit liegen",
        variant: "destructive"
      });
      return;
    }

    // Check if already requested for this date
    const existingRequest = sickRequests.find(
      req => req.date === format(selectedDate, 'yyyy-MM-dd') && req.status !== 'rejected'
    );

    if (existingRequest) {
      toast({
        title: "Fehler",
        description: "Für dieses Datum existiert bereits eine Krankmeldung",
        variant: "destructive"
      });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from('sick_requests')
        .insert({
          agent_id: agent.id,
          project_id: agent.project_id,
          date: format(selectedDate, 'yyyy-MM-dd'),
          reason: reason.trim() || null,
          status: 'pending'
        });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Krankmeldung wurde eingereicht"
      });

      // Reset form
      setSelectedDate(undefined);
      setReason("");
      fetchAgentData();
    } catch (error) {
      console.error('Error submitting sick request:', error);
      toast({
        title: "Fehler",
        description: "Krankmeldung konnte nicht eingereicht werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    try {
      const { error } = await supabase
        .from('sick_requests')
        .delete()
        .eq('id', requestId);

      if (error) throw error;

      toast({
        title: "Gelöscht",
        description: "Krankmeldung wurde erfolgreich gelöscht"
      });

      fetchAgentData();
    } catch (error) {
      console.error('Error deleting sick request:', error);
      toast({
        title: "Fehler",
        description: "Krankmeldung konnte nicht gelöscht werden",
        variant: "destructive"
      });
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'approved':
        return 'default';
      case 'rejected':
        return 'destructive';
      default:
        return 'secondary';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'approved':
        return 'Genehmigt';
      case 'rejected':
        return 'Abgelehnt';
      default:
        return 'Ausstehend';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle2 className="h-4 w-4 text-green-600" />;
      case 'rejected':
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Clock className="h-4 w-4 text-orange-500" />;
    }
  };

  const pendingCount = sickRequests.filter(req => req.status === 'pending').length;
  const approvedCount = sickRequests.filter(req => req.status === 'approved').length;
  const rejectedCount = sickRequests.filter(req => req.status === 'rejected').length;
  
  // Count approved sick days in current month
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  const monthlyApprovedCount = sickRequests.filter(req => {
    const reqDate = new Date(req.date);
    return req.status === 'approved' && 
           reqDate.getMonth() === currentMonth && 
           reqDate.getFullYear() === currentYear;
  }).length;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          icon={HeartPulse}
          title="Krankmeldung"
          subtitle="Melde dich krank und verfolge den Status deiner Krankmeldungen"
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Offene Anfragen</CardTitle>
              <Clock className="h-3 w-3 sm:h-4 sm:w-4 text-orange-500" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0">
              <div className="text-lg sm:text-2xl font-bold">{pendingCount}</div>
              <p className="text-xs text-muted-foreground">Warten auf Bestätigung</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Genehmigt</CardTitle>
              <CheckCircle2 className="h-3 w-3 sm:h-4 sm:w-4 text-green-600" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0">
              <div className="text-lg sm:text-2xl font-bold">{approvedCount}</div>
              <p className="text-xs text-muted-foreground">Bestätigt vom WMF</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Abgelehnt</CardTitle>
              <XCircle className="h-3 w-3 sm:h-4 sm:w-4 text-red-600" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0">
              <div className="text-lg sm:text-2xl font-bold">{rejectedCount}</div>
              <p className="text-xs text-muted-foreground">Nicht genehmigt</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Kranktage</CardTitle>
              <CalendarDays className="h-3 w-3 sm:h-4 sm:w-4 text-red-500" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0">
              <div className="text-lg sm:text-2xl font-bold">{monthlyApprovedCount}</div>
              <p className="text-xs text-muted-foreground">Tage diesen Monat</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* New Request Form */}
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="flex items-center space-x-2 text-base sm:text-lg">
                <AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5 text-orange-500" />
                <span>Neue Krankmeldung</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label>Datum auswählen</Label>
                  <div className="border rounded-lg p-4 bg-card">
                    <CalendarComponent
                      mode="single"
                      selected={selectedDate}
                      onSelect={setSelectedDate}
                      disabled={date => {
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        return date < today;
                      }}
                      locale={de}
                      className="p-0 pointer-events-auto"
                      classNames={{
                        cell: "h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected])]:bg-transparent focus-within:relative focus-within:z-20",
                        day_selected: "bg-gradient-to-br from-red-500 to-rose-600 text-white font-bold border-2 border-red-300 hover:from-red-600 hover:to-rose-700 shadow-lg transform scale-105 z-10 transition-all duration-200 rounded-md",
                        day_today: "bg-gradient-to-br from-orange-400 to-amber-500 text-white font-bold border border-orange-300 shadow-md transition-all duration-200"
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reason">Grund (optional)</Label>
                  <Textarea
                    id="reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="z.B. Grippe, Erkältung..."
                    rows={3}
                  />
                </div>

                {selectedDate && (
                  <div className="p-3 bg-orange-50 dark:bg-orange-950/30 rounded-lg border border-orange-200 dark:border-orange-800">
                    <p className="text-sm font-medium text-orange-800 dark:text-orange-200">
                      Krankmeldung für: {format(selectedDate, 'EEEE, dd. MMMM yyyy', { locale: de })}
                    </p>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full"
                  disabled={!selectedDate || loading}
                >
                  {loading ? "Wird eingereicht..." : "Krankmeldung einreichen"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Requests History */}
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="flex items-center space-x-2 text-base sm:text-lg">
                <HeartPulse className="h-4 w-4 sm:h-5 sm:w-5" />
                <span>Meine Krankmeldungen</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0">
              {sickRequests.length > 0 ? (
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Datum</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Aktion</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sickRequests.map((request) => (
                        <TableRow key={request.id}>
                          <TableCell>
                            <div>
                              <div className="font-medium">
                                {format(new Date(request.date), 'dd.MM.yyyy')}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {format(new Date(request.date), 'EEEE', { locale: de })}
                              </div>
                              {request.reason && (
                                <div className="text-xs text-muted-foreground mt-1">
                                  {request.reason}
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {getStatusIcon(request.status)}
                              <Badge variant={getStatusBadgeVariant(request.status)}>
                                {getStatusText(request.status)}
                              </Badge>
                            </div>
                            {request.wmf_feedback && (
                              <div className="text-xs text-muted-foreground mt-1">
                                Feedback: {request.wmf_feedback}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {request.status === 'pending' && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="sm">
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Krankmeldung löschen?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      Möchten Sie diese Krankmeldung wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => handleDeleteRequest(request.id)}
                                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    >
                                      Löschen
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <HeartPulse className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>Keine Krankmeldungen vorhanden</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
