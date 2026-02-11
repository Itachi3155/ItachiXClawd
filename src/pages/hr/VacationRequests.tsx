import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CalendarDays, Check, X, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

interface VacationRequest {
  id: string;
  agent_id: string;
  start_date: string;
  end_date: string;
  reason?: string;
  status: 'requested' | 'approved' | 'rejected';
  hr_feedback?: string;
  created_at: string;
  agent: {
    name: string;
  };
}

export default function VacationRequests() {
  const [vacationRequests, setVacationRequests] = useState<VacationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState<VacationRequest | null>(null);
  const [isApproveDialogOpen, setIsApproveDialogOpen] = useState(false);
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    fetchVacationRequests();
  }, []);

  const fetchVacationRequests = async () => {
    try {
      setLoading(true);
      
      // First get vacations
      const { data: vacationsData, error: vacationsError } = await supabase
        .from('vacations')
        .select('*')
        .order('created_at', { ascending: false });

      if (vacationsError) throw vacationsError;

      // Then for each vacation, get the agent info
      const requestsWithAgents = await Promise.all(
        (vacationsData || []).map(async (vacation) => {
          const { data: agent } = await supabase
            .from('users')
            .select('name')
            .eq('id', vacation.agent_id)
            .single();

          return {
            ...vacation,
            agent: agent || { name: 'Unknown Agent' }
          };
        })
      );

      setVacationRequests(requestsWithAgents);
    } catch (error) {
      console.error('Error fetching vacation requests:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsanträge konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleApproveRequest = async () => {
    if (!selectedRequest) return;

    try {
      const { error } = await supabase
        .from('vacations')
        .update({ 
          status: 'approved',
          hr_feedback: feedback || null
        })
        .eq('id', selectedRequest.id);

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: "Urlaubsantrag wurde genehmigt",
      });

      setIsApproveDialogOpen(false);
      setSelectedRequest(null);
      setFeedback("");
      fetchVacationRequests();
    } catch (error: any) {
      console.error('Error approving request:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsantrag konnte nicht genehmigt werden",
        variant: "destructive",
      });
    }
  };

  const handleRejectRequest = async () => {
    if (!selectedRequest) return;

    try {
      if (!feedback.trim()) {
        toast({
          title: "Fehler",
          description: "Bitte geben Sie eine Begründung für die Ablehnung ein",
          variant: "destructive",
        });
        return;
      }

      const { error } = await supabase
        .from('vacations')
        .update({ 
          status: 'rejected',
          hr_feedback: feedback
        })
        .eq('id', selectedRequest.id);

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: "Urlaubsantrag wurde abgelehnt",
      });

      setIsRejectDialogOpen(false);
      setSelectedRequest(null);
      setFeedback("");
      fetchVacationRequests();
    } catch (error: any) {
      console.error('Error rejecting request:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsantrag konnte nicht abgelehnt werden",
        variant: "destructive",
      });
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    try {
      const { error } = await supabase
        .from('vacations')
        .delete()
        .eq('id', requestId);

      if (error) throw error;

      toast({
        title: "Gelöscht",
        description: "Urlaubsantrag wurde erfolgreich gelöscht",
      });

      fetchVacationRequests();
    } catch (error: any) {
      console.error('Error deleting request:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsantrag konnte nicht gelöscht werden",
        variant: "destructive",
      });
    }
  };

  const getStatusBadge = (status: string) => {
    const variants = {
      requested: 'default',
      approved: 'default',
      rejected: 'destructive'
    } as const;
    
    const icons = {
      requested: <CalendarDays className="h-3 w-3 mr-1" />,
      approved: <Check className="h-3 w-3 mr-1" />,
      rejected: <X className="h-3 w-3 mr-1" />
    };

    return (
      <Badge variant={variants[status as keyof typeof variants] || 'default'}>
        {icons[status as keyof typeof icons]}
        {status === 'requested' ? 'Beantragt' : status === 'approved' ? 'Genehmigt' : 'Abgelehnt'}
      </Badge>
    );
  };

  const calculateDays = (startDate: string, endDate: string) => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays + 1; // Include both start and end date
  };

  const pendingRequests = vacationRequests.filter(req => req.status === 'requested');
  const processedRequests = vacationRequests.filter(req => req.status !== 'requested');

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
        <div className="flex justify-between items-center">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Urlaubsanträge</h1>
        </div>

        {/* Pending Requests */}
        <Card>
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5" />
              Ausstehende Anträge ({pendingRequests.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 sm:p-6">
            {/* Mobile View */}
            <div className="sm:hidden">
              {pendingRequests.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground">
                  Keine ausstehenden Anträge
                </div>
              ) : (
                <div className="space-y-4 p-4">
                  {pendingRequests.map((request) => (
                    <div key={request.id} className="border rounded-lg p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-semibold text-sm">{request.agent.name}</h3>
                          <p className="text-xs text-muted-foreground">
                            {new Date(request.start_date).toLocaleDateString('de-DE')} - {new Date(request.end_date).toLocaleDateString('de-DE')}
                          </p>
                        </div>
                        <Badge variant="outline" className="text-xs">
                          {calculateDays(request.start_date, request.end_date)} Tage
                        </Badge>
                      </div>
                      
                      {request.reason && (
                        <div className="text-sm">
                          <span className="text-muted-foreground">Grund: </span>
                          {request.reason}
                        </div>
                      )}
                      
                      <div className="text-xs text-muted-foreground">
                        Beantragt: {new Date(request.created_at).toLocaleDateString('de-DE')}
                      </div>
                      
                       <div className="flex flex-col gap-2 pt-2">
                         <Button
                           size="sm"
                           className="w-full"
                           onClick={() => {
                             setSelectedRequest(request);
                             setIsApproveDialogOpen(true);
                           }}
                         >
                           <Check className="h-4 w-4 mr-2" />
                           Genehmigen
                         </Button>
                         <Button
                           variant="destructive"
                           size="sm"
                           className="w-full"
                           onClick={() => {
                             setSelectedRequest(request);
                             setIsRejectDialogOpen(true);
                           }}
                         >
                           <X className="h-4 w-4 mr-2" />
                           Ablehnen
                         </Button>
                         <AlertDialog>
                           <AlertDialogTrigger asChild>
                             <Button 
                               variant="outline" 
                               size="sm" 
                               className="w-full hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                             >
                               <Trash2 className="h-4 w-4 mr-2" />
                               Löschen
                             </Button>
                           </AlertDialogTrigger>
                           <AlertDialogContent>
                             <AlertDialogHeader>
                               <AlertDialogTitle>Urlaubsantrag löschen?</AlertDialogTitle>
                               <AlertDialogDescription>
                                 Diese Aktion kann nicht rückgängig gemacht werden. Der Urlaubsantrag wird dauerhaft gelöscht.
                               </AlertDialogDescription>
                             </AlertDialogHeader>
                             <AlertDialogFooter>
                               <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                               <AlertDialogAction 
                                 onClick={() => handleDeleteRequest(request.id)}
                                 className="bg-red-600 hover:bg-red-700"
                               >
                                 Löschen
                               </AlertDialogAction>
                             </AlertDialogFooter>
                           </AlertDialogContent>
                         </AlertDialog>
                       </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Desktop View */}
            <div className="hidden sm:block">
               <Table>
                 <TableHeader>
                   <TableRow>
                     <TableHead>Agent</TableHead>
                     <TableHead>Von</TableHead>
                     <TableHead>Bis</TableHead>
                     <TableHead>Tage</TableHead>
                     <TableHead>Grund</TableHead>
                     <TableHead>Beantragt am</TableHead>
                     <TableHead>Aktionen</TableHead>
                   </TableRow>
                 </TableHeader>
                 <TableBody>
                   {pendingRequests.length === 0 ? (
                     <TableRow>
                       <TableCell colSpan={8} className="text-center text-muted-foreground">
                         Keine ausstehenden Anträge
                       </TableCell>
                     </TableRow>
                   ) : (
                     pendingRequests.map((request) => (
                       <TableRow key={request.id}>
                         <TableCell className="font-medium">{request.agent.name}</TableCell>
                         <TableCell>{new Date(request.start_date).toLocaleDateString('de-DE')}</TableCell>
                         <TableCell>{new Date(request.end_date).toLocaleDateString('de-DE')}</TableCell>
                         <TableCell>{calculateDays(request.start_date, request.end_date)}</TableCell>
                         <TableCell>{request.reason || '-'}</TableCell>
                         <TableCell>{new Date(request.created_at).toLocaleDateString('de-DE')}</TableCell>
                         <TableCell>
                           <div className="flex gap-2">
                             <Button
                               size="sm"
                               onClick={() => {
                                 setSelectedRequest(request);
                                 setIsApproveDialogOpen(true);
                               }}
                             >
                               <Check className="h-4 w-4 mr-1" />
                               Genehmigen
                             </Button>
                             <Button
                               variant="destructive"
                               size="sm"
                               onClick={() => {
                                 setSelectedRequest(request);
                                 setIsRejectDialogOpen(true);
                               }}
                             >
                               <X className="h-4 w-4 mr-1" />
                               Ablehnen
                             </Button>
                             <AlertDialog>
                               <AlertDialogTrigger asChild>
                                 <Button 
                                   variant="ghost" 
                                   size="sm" 
                                   className="p-2 hover:bg-red-50 hover:text-red-600"
                                 >
                                   <Trash2 className="h-4 w-4" />
                                 </Button>
                               </AlertDialogTrigger>
                               <AlertDialogContent>
                                 <AlertDialogHeader>
                                   <AlertDialogTitle>Urlaubsantrag löschen?</AlertDialogTitle>
                                   <AlertDialogDescription>
                                     Diese Aktion kann nicht rückgängig gemacht werden. Der Urlaubsantrag wird dauerhaft gelöscht.
                                   </AlertDialogDescription>
                                 </AlertDialogHeader>
                                 <AlertDialogFooter>
                                   <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                                   <AlertDialogAction 
                                     onClick={() => handleDeleteRequest(request.id)}
                                     className="bg-red-600 hover:bg-red-700"
                                   >
                                     Löschen
                                   </AlertDialogAction>
                                 </AlertDialogFooter>
                               </AlertDialogContent>
                             </AlertDialog>
                           </div>
                         </TableCell>
                       </TableRow>
                     ))
                   )}
                 </TableBody>
               </Table>
            </div>
          </CardContent>
        </Card>

        {/* Processed Requests */}
        <Card>
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="text-base sm:text-lg">Bearbeitete Anträge ({processedRequests.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0 sm:p-6">
            {/* Mobile View */}
            <div className="sm:hidden">
              {processedRequests.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground">
                  Keine bearbeiteten Anträge
                </div>
              ) : (
                <div className="space-y-4 p-4">
                  {processedRequests.map((request) => (
                    <div key={request.id} className="border rounded-lg p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-semibold text-sm">{request.agent.name}</h3>
                          <p className="text-xs text-muted-foreground">
                            {new Date(request.start_date).toLocaleDateString('de-DE')} - {new Date(request.end_date).toLocaleDateString('de-DE')}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {getStatusBadge(request.status)}
                          <Badge variant="outline" className="text-xs">
                            {calculateDays(request.start_date, request.end_date)} Tage
                          </Badge>
                        </div>
                      </div>
                      
                       {request.hr_feedback && (
                         <div className="text-sm bg-muted/20 p-2 rounded mt-2">
                           <span className="text-muted-foreground font-medium">HR Rückmeldung: </span>
                           <span className="text-sm">{request.hr_feedback}</span>
                         </div>
                       )}
                      
                       <div className="text-xs text-muted-foreground flex justify-between items-center">
                         <span>Beantragt: {new Date(request.created_at).toLocaleDateString('de-DE')}</span>
                         <AlertDialog>
                           <AlertDialogTrigger asChild>
                             <Button 
                               variant="ghost" 
                               size="sm" 
                               className="p-1 h-auto hover:bg-red-50 hover:text-red-600"
                             >
                               <Trash2 className="h-4 w-4" />
                             </Button>
                           </AlertDialogTrigger>
                           <AlertDialogContent>
                             <AlertDialogHeader>
                               <AlertDialogTitle>Urlaubsantrag löschen?</AlertDialogTitle>
                               <AlertDialogDescription>
                                 Diese Aktion kann nicht rückgängig gemacht werden. Der Urlaubsantrag wird dauerhaft gelöscht.
                               </AlertDialogDescription>
                             </AlertDialogHeader>
                             <AlertDialogFooter>
                               <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                               <AlertDialogAction 
                                 onClick={() => handleDeleteRequest(request.id)}
                                 className="bg-red-600 hover:bg-red-700"
                               >
                                 Löschen
                               </AlertDialogAction>
                             </AlertDialogFooter>
                           </AlertDialogContent>
                         </AlertDialog>
                       </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Desktop View */}
            <div className="hidden sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Von</TableHead>
                    <TableHead>Bis</TableHead>
                    <TableHead>Tage</TableHead>
                    <TableHead>Status</TableHead>
                     <TableHead>HR Feedback</TableHead>
                     <TableHead>Beantragt am</TableHead>
                     <TableHead>Aktionen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                   {processedRequests.length === 0 ? (
                     <TableRow>
                       <TableCell colSpan={8} className="text-center text-muted-foreground">
                         Keine bearbeiteten Anträge
                       </TableCell>
                     </TableRow>
                  ) : (
                    processedRequests.map((request) => (
                      <TableRow key={request.id}>
                        <TableCell className="font-medium">{request.agent.name}</TableCell>
                        <TableCell>{new Date(request.start_date).toLocaleDateString('de-DE')}</TableCell>
                        <TableCell>{new Date(request.end_date).toLocaleDateString('de-DE')}</TableCell>
                        <TableCell>{calculateDays(request.start_date, request.end_date)}</TableCell>
                         <TableCell>{getStatusBadge(request.status)}</TableCell>
                         <TableCell>{request.hr_feedback || '-'}</TableCell>
                         <TableCell>{new Date(request.created_at).toLocaleDateString('de-DE')}</TableCell>
                         <TableCell>
                           <AlertDialog>
                             <AlertDialogTrigger asChild>
                               <Button 
                                 variant="ghost" 
                                 size="sm" 
                                 className="p-2 hover:bg-red-50 hover:text-red-600"
                               >
                                 <Trash2 className="h-4 w-4" />
                               </Button>
                             </AlertDialogTrigger>
                             <AlertDialogContent>
                               <AlertDialogHeader>
                                 <AlertDialogTitle>Urlaubsantrag löschen?</AlertDialogTitle>
                                 <AlertDialogDescription>
                                   Diese Aktion kann nicht rückgängig gemacht werden. Der Urlaubsantrag wird dauerhaft gelöscht.
                                 </AlertDialogDescription>
                               </AlertDialogHeader>
                               <AlertDialogFooter>
                                 <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                                 <AlertDialogAction 
                                   onClick={() => handleDeleteRequest(request.id)}
                                   className="bg-red-600 hover:bg-red-700"
                                 >
                                   Löschen
                                 </AlertDialogAction>
                               </AlertDialogFooter>
                             </AlertDialogContent>
                           </AlertDialog>
                         </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* Approve Dialog */}
        <Dialog open={isApproveDialogOpen} onOpenChange={setIsApproveDialogOpen}>
          <DialogContent className="sm:max-w-md mx-4">
            <DialogHeader>
              <DialogTitle className="text-lg">Urlaubsantrag genehmigen</DialogTitle>
              <DialogDescription className="text-sm">
                Möchten Sie den Urlaubsantrag von {selectedRequest?.agent.name} genehmigen?
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="approve-feedback" className="text-sm">Feedback (optional)</Label>
                <Textarea
                  id="approve-feedback"
                  placeholder="Kommentar zur Genehmigung..."
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  className="text-sm"
                />
              </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setIsApproveDialogOpen(false)} className="w-full sm:w-auto">
                Abbrechen
              </Button>
              <Button onClick={handleApproveRequest} className="w-full sm:w-auto">
                Genehmigen
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reject Dialog */}
        <Dialog open={isRejectDialogOpen} onOpenChange={setIsRejectDialogOpen}>
          <DialogContent className="sm:max-w-md mx-4">
            <DialogHeader>
              <DialogTitle className="text-lg">Urlaubsantrag ablehnen</DialogTitle>
              <DialogDescription className="text-sm">
                Möchten Sie den Urlaubsantrag von {selectedRequest?.agent.name} ablehnen?
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="reject-feedback" className="text-sm">Ablehnungsgrund</Label>
                <Textarea
                  id="reject-feedback"
                  placeholder="Grund für die Ablehnung..."
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  required
                  className="text-sm"
                />
              </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setIsRejectDialogOpen(false)} className="w-full sm:w-auto">
                Abbrechen
              </Button>
              <Button variant="destructive" onClick={handleRejectRequest} className="w-full sm:w-auto">
                Ablehnen
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}