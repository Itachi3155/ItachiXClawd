import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { Calendar, CalendarIcon, Plus, Clock, CalendarDays, AlertCircle, CheckCircle2, Trash2, Briefcase } from "lucide-react";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, isWeekend } from "date-fns";
import { cn } from "@/lib/utils";
import { de } from "date-fns/locale";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export default function VacationRequest() {
  const {
    profile
  } = useAuth();
  const [agent, setAgent] = useState(null);
  const [workingHours, setWorkingHours] = useState(null);
  const [vacationRequests, setVacationRequests] = useState([]);
  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [endDatePopoverOpen, setEndDatePopoverOpen] = useState(false);
  const [hoveredDate, setHoveredDate] = useState<Date | null>(null);

  // Function to check if a date is disabled (weekend or past date)
  const isDateDisabled = (date: Date) => {
    // Disable past dates (before today)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const checkDate = new Date(date);
    checkDate.setHours(0, 0, 0, 0);
    
    if (checkDate < today) {
      return true;
    }

    // Disable weekends (Saturday = 6, Sunday = 0)
    if (isWeekend(date)) {
      return true;
    }

    return false;
  };

  // Handle start date selection and sync to end date
  const handleStartDateSelect = (date: Date | undefined) => {
    console.log('Start date selected:', date);
    setStartDate(date);
    setEndDate(undefined); // Reset end date when start date changes
    setHoveredDate(null); // Reset hover state
    // Auto-open end date popover when start date is selected
    if (date) {
      setTimeout(() => setEndDatePopoverOpen(true), 300);
    }
  };

  // Calculate range including hovered date for preview
  const getRangePreview = () => {
    if (!startDate) return [];
    const endDateForCalc = hoveredDate || endDate;
    if (!endDateForCalc || endDateForCalc < startDate) return [];
    
    const days: Date[] = [];
    const current = new Date(startDate);
    
    while (current <= endDateForCalc) {
      if (!isDateDisabled(current)) {
        days.push(new Date(current));
      }
      current.setDate(current.getDate() + 1);
    }
    return days;
  };

  // Improved date calculation excluding weekends and holidays
  const calculateWorkingDays = () => {
    if (!startDate || !endDate) return 0;
    let current = new Date(startDate);
    const end = new Date(endDate);
    let workingDays = 0;
    while (current <= end) {
      if (!isDateDisabled(current)) {
        workingDays++;
      }
      current.setDate(current.getDate() + 1);
    }
    return workingDays;
  };
  useEffect(() => {
    fetchAgentData();
  }, []);
  const fetchAgentData = async () => {
    try {
      // Get current user data
      const {
        data: userData
      } = await supabase.from('users').select('id').eq('auth_user_id', (await supabase.auth.getUser()).data.user?.id).single();
      if (!userData) {
        console.error('No user found for current user');
        return;
      }
      setAgent(userData);

      // Get working hours for this agent
      const {
        data: workingHoursData
      } = await supabase.from('working_hours').select('*').eq('agent_id', userData.id).single();
      setWorkingHours(workingHoursData);

      // Get vacation requests for this agent
      const {
        data: vacationsData
      } = await supabase.from('vacations').select('*').eq('agent_id', userData.id).order('created_at', {
        ascending: false
      });
      setVacationRequests(vacationsData || []);
    } catch (error) {
      console.error('Error fetching agent data:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden",
        variant: "destructive"
      });
    }
  };
  const calculateDays = () => {
    return calculateWorkingDays();
  };

  // Calculate future accrued vacation days based on months until vacation start
  const calculateFutureVacationDays = (vacationStartDate: Date) => {
    const MONTHLY_ACCRUAL = 20 / 12; // 1.6667 days per month
    const currentDays = workingHours?.remaining_vacation_days || 0;
    
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    const startMonth = vacationStartDate.getMonth();
    const startYear = vacationStartDate.getFullYear();
    
    // Calculate months between now and vacation start
    let monthsDiff = (startYear - currentYear) * 12 + (startMonth - currentMonth);
    
    // Don't count the current month if we're past the 1st (accrual happens on 1st)
    if (now.getDate() > 1) {
      monthsDiff = Math.max(0, monthsDiff);
    }
    
    // Calculate future accrued days
    const futureAccrual = monthsDiff * MONTHLY_ACCRUAL;
    
    return {
      currentDays,
      futureAccrual: Math.max(0, futureAccrual),
      totalAvailable: currentDays + Math.max(0, futureAccrual),
      monthsUntilVacation: monthsDiff
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || !reason.trim()) {
      toast({
        title: "Fehler",
        description: "Bitte füllen Sie alle Felder aus",
        variant: "destructive"
      });
      return;
    }
    if (startDate > endDate) {
      toast({
        title: "Fehler",
        description: "Startdatum muss vor dem Enddatum liegen",
        variant: "destructive"
      });
      return;
    }
    // No validation for available days - allow negative balance
    setLoading(true);
    try {
      // Get agent's project
      const { data: projectData } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', agent.id)
        .single();

      if (!projectData) {
        throw new Error('Kein Projekt zugewiesen');
      }

      const {
        error
      } = await supabase.from('vacations').insert({
        agent_id: agent.id,
        project_id: projectData.project_id,
        start_date: format(startDate, 'yyyy-MM-dd'),
        end_date: format(endDate, 'yyyy-MM-dd'),
        reason: reason.trim(),
        status: 'requested'
      });
      if (error) throw error;
      toast({
        title: "Erfolg",
        description: "Urlaubsantrag wurde eingereicht"
      });

          // Reset form
          setStartDate(undefined);
          setEndDate(undefined);
          setReason("");
          setEndDatePopoverOpen(false);
          setHoveredDate(null);
      fetchAgentData(); // Refresh data
    } catch (error) {
      console.error('Error submitting vacation request:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsantrag konnte nicht eingereicht werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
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

      fetchAgentData(); // Refresh data
    } catch (error) {
      console.error('Error deleting vacation request:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsantrag konnte nicht gelöscht werden",
        variant: "destructive",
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
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          icon={Briefcase}
          title="Urlaub beantragen"
          subtitle="Verwalte deine Urlaubsanträge und verfügbaren Urlaubstage"
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {/* Vacation Stats */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Verfügbare Urlaubstage</CardTitle>
              <CalendarDays className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4 py-0">
              <div className="text-lg sm:text-2xl font-bold">{workingHours?.remaining_vacation_days || 0}</div>
              <p className="text-xs text-muted-foreground">Verbleibende Tage</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Offene Anträge</CardTitle>
              <AlertCircle className="h-3 w-3 sm:h-4 sm:w-4 text-orange-500" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4">
              <div className="text-lg sm:text-2xl font-bold">
                {vacationRequests.filter((req: any) => req.status === 'requested').length}
              </div>
              <p className="text-xs text-muted-foreground">Noch nicht bearbeitet</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Genehmigte Anträge</CardTitle>
              <CheckCircle2 className="h-3 w-3 sm:h-4 sm:w-4 text-green-600" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4 py-0">
              <div className="text-lg sm:text-2xl font-bold">
                {vacationRequests.filter((req: any) => req.status === 'approved').length}
              </div>
              <p className="text-xs text-muted-foreground">Dieses Jahr</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-3 sm:p-4">
              <CardTitle className="text-xs sm:text-sm font-medium">Überstunden</CardTitle>
              <Clock className="h-3 w-3 sm:h-4 sm:w-4 text-blue-600" />
            </CardHeader>
            <CardContent className="p-3 sm:p-4 py-0">
              <div className="text-lg sm:text-2xl font-bold">{workingHours?.plus_hours || 0}</div>
              <p className="text-xs text-muted-foreground">Zusätzliche Stunden</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* New Request Form */}
          <Card>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="flex items-center space-x-2 text-base sm:text-lg">
                <Plus className="h-4 w-4 sm:h-5 sm:w-5" />
                <span>Neuer Urlaubsantrag</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Permanent Calendar */}
                <div className="space-y-2">
                  <Label>Zeitraum auswählen</Label>
                  <div className="border rounded-lg p-4 bg-card">
                    <CalendarComponent 
                      mode="single"
                      selected={startDate}
                      onSelect={(date) => {
                        if (!startDate || (startDate && endDate)) {
                          // Start new selection
                          setStartDate(date);
                          setEndDate(undefined);
                          setHoveredDate(null);
                        } else if (startDate && !endDate && date) {
                          // Set end date
                          if (date >= startDate) {
                            setEndDate(date);
                            setHoveredDate(null);
                          } else {
                            // If selected date is before start, make it the new start
                            setStartDate(date);
                            setEndDate(undefined);
                            setHoveredDate(null);
                          }
                        }
                      }}
                      disabled={date => {
                        const disabled = isDateDisabled(date);
                        return disabled;
                      }}
                      modifiers={{
                        range_start: startDate ? [startDate] : [],
                        range_end: endDate ? [endDate] : [],
                        range_middle: (() => {
                          if (endDate && startDate) {
                            // Show actual selected range
                            const rangePreview = getRangePreview();
                            return rangePreview.length > 2 ? rangePreview.slice(1, -1) : [];
                          } else if (hoveredDate && startDate && hoveredDate > startDate) {
                            // Show hover preview
                            const days: Date[] = [];
                            const current = new Date(startDate);
                            current.setDate(current.getDate() + 1);
                            while (current < hoveredDate) {
                              if (!isDateDisabled(current)) {
                                days.push(new Date(current));
                              }
                              current.setDate(current.getDate() + 1);
                            }
                            return days;
                          }
                          return [];
                        })()
                      }}
                      onDayMouseEnter={(date) => {
                        if (startDate && !endDate && date >= startDate && !isDateDisabled(date)) {
                          setHoveredDate(date);
                        }
                      }}
                      onDayMouseLeave={() => {
                        if (startDate && !endDate) {
                          setHoveredDate(null);
                        }
                      }}
                      locale={de}
                      className="p-0 pointer-events-auto"
                      classNames={{
                        months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
                        month: "space-y-4",
                        caption: "flex justify-center pt-1 relative items-center",
                        caption_label: "text-sm font-medium",
                        table: "w-full border-collapse space-y-1",
                        head_row: "flex",
                        head_cell: "text-muted-foreground rounded-md w-10 font-normal text-[0.8rem]",
                        row: "flex w-full mt-2",
                        cell: "h-10 w-10 text-center text-sm p-0 relative focus-within:relative focus-within:z-20 transition-all duration-200",
                        day: cn(
                          "rounded-lg h-10 w-10 p-0 font-medium transition-all duration-200 hover:scale-105 hover:shadow-md",
                          "focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
                        ),
                        day_selected: "bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold border-2 border-blue-300 hover:from-blue-600 hover:to-indigo-700 shadow-lg transform scale-105 z-10 transition-all duration-200",
                        day_today: "bg-gradient-to-br from-orange-400 to-amber-500 text-white font-bold border border-orange-300 shadow-md transition-all duration-200",
                        day_disabled: "text-muted-foreground/30 opacity-30 cursor-not-allowed bg-muted/20",
                        day_range_start: "bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold border-2 border-blue-400 hover:from-blue-600 hover:to-indigo-700 shadow-lg transform scale-105 z-10 transition-all duration-200",
                        day_range_end: "bg-gradient-to-br from-pink-500 to-rose-600 text-white font-bold border-2 border-pink-400 hover:from-pink-600 hover:to-rose-700 shadow-lg transform scale-105 z-10 transition-all duration-200",
                        day_range_middle: hoveredDate && !endDate ? 
                          "bg-gradient-to-r from-blue-100/70 to-purple-100/70 text-blue-900 dark:from-blue-900/30 dark:to-purple-900/30 dark:text-blue-100 border border-blue-200/50 shadow-sm rounded-md transition-all duration-200" :
                          "bg-gradient-to-r from-blue-100/80 to-purple-100/80 text-blue-900 dark:from-blue-900/30 dark:to-purple-900/30 dark:text-blue-100 hover:from-blue-200/90 hover:to-purple-200/90 border border-blue-200/30 shadow-sm transition-all duration-200",
                        day_outside: "text-muted-foreground/20 opacity-20"
                      }}
                    />
                  </div>
                </div>

                {/* Live preview while hovering */}
                {startDate && hoveredDate && !endDate && (
                  <div className="p-4 bg-gradient-to-r from-blue-50/50 via-purple-50/50 to-indigo-50/50 dark:from-blue-950/20 dark:via-purple-950/20 dark:to-indigo-950/20 rounded-lg border border-blue-200/50 dark:border-purple-500/30 animate-in fade-in duration-200">
                    <p className="text-sm font-medium text-blue-900 dark:text-blue-200">
                      <strong>Vorschau:</strong> {format(startDate, "dd.MM.yyyy", { locale: de })} - {format(hoveredDate, "dd.MM.yyyy", { locale: de })}
                    </p>
                    <p className="text-sm text-blue-700 dark:text-blue-300">
                      Arbeitstage: {(() => {
                        let current = new Date(startDate);
                        const end = new Date(hoveredDate);
                        let workingDays = 0;
                        while (current <= end) {
                          if (!isDateDisabled(current)) {
                            workingDays++;
                          }
                          current.setDate(current.getDate() + 1);
                        }
                        return workingDays;
                      })()}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Klicken Sie auf das End-Datum um die Auswahl zu bestätigen
                    </p>
                  </div>
                )}

                {/* Final selection info */}
                {startDate && endDate && (() => {
                  const requestedDays = calculateWorkingDays();
                  const futureCalc = calculateFutureVacationDays(startDate);
                  const balanceAfter = futureCalc.totalAvailable - requestedDays;
                  const isNegative = balanceAfter < 0;
                  
                  return (
                    <div className="p-4 bg-gradient-to-r from-green-50/50 via-emerald-50/50 to-teal-50/50 dark:from-green-950/20 dark:via-emerald-950/20 dark:to-teal-950/20 rounded-lg border border-green-200/50 dark:border-emerald-500/30">
                      <p className="text-sm font-medium text-green-900 dark:text-green-200 mb-2">
                        <strong>Ausgewählter Zeitraum:</strong> {format(startDate, "dd.MM.yyyy", { locale: de })} - {format(endDate, "dd.MM.yyyy", { locale: de })}
                      </p>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div className="bg-white/50 dark:bg-black/20 p-2 rounded">
                          <p className="text-xs text-muted-foreground">Arbeitstage</p>
                          <p className="font-bold text-green-700 dark:text-green-300">{requestedDays} Tage</p>
                        </div>
                        <div className="bg-white/50 dark:bg-black/20 p-2 rounded">
                          <p className="text-xs text-muted-foreground">Aktuell verfügbar</p>
                          <p className="font-bold text-blue-700 dark:text-blue-300">
                            {futureCalc.currentDays.toFixed(1)} Tage
                          </p>
                        </div>
                      </div>
                      
                      {futureCalc.futureAccrual > 0 && (
                        <div className="mt-3 p-2 bg-blue-50/50 dark:bg-blue-950/20 rounded border border-blue-200/50">
                          <p className="text-xs text-blue-700 dark:text-blue-300">
                            Bis zum Urlaubsstart ({futureCalc.monthsUntilVacation} Monat{futureCalc.monthsUntilVacation !== 1 ? 'e' : ''}) sammeln Sie noch ca. <strong>{futureCalc.futureAccrual.toFixed(1)}</strong> Tage an.
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Geschätzte Tage bei Urlaubsstart: <strong>{futureCalc.totalAvailable.toFixed(1)}</strong>
                          </p>
                        </div>
                      )}
                      
                      <div className="mt-3 p-2 rounded bg-white/50 dark:bg-black/20">
                        <p className="text-xs text-muted-foreground">Verbleibend nach Urlaub</p>
                        <p className={`font-bold ${isNegative ? 'text-red-600 dark:text-red-400' : 'text-purple-700 dark:text-purple-300'}`}>
                          {balanceAfter.toFixed(1)} Tage {isNegative && '(Minusstunden)'}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-2">
                  <Label htmlFor="reason">Grund</Label>
                  <Textarea id="reason" placeholder="Grund für den Urlaubsantrag" value={reason} onChange={e => setReason(e.target.value)} />
                </div>

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Wird eingereicht..." : "Antrag einreichen"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Request History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Calendar className="h-5 w-5" />
                <span>Meine Anträge</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {vacationRequests.length === 0 ? <div className="text-center py-8">
                  <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">Keine Urlaubsanträge vorhanden</p>
                </div> : <div className="space-y-4">
                  {vacationRequests.slice(0, 5).map((request: any) => <div key={request.id} className="p-4 border rounded-lg">
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex-1">
                          <p className="font-medium">
                            {format(new Date(request.start_date), "dd.MM.yyyy")} - {format(new Date(request.end_date), "dd.MM.yyyy")}
                          </p>
                          <p className="text-sm text-muted-foreground mb-1">{request.reason}</p>
                          <p className="text-xs text-muted-foreground">
                            {Math.ceil(Math.abs(new Date(request.end_date).getTime() - new Date(request.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1} Tage
                          </p>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Badge variant={getStatusBadgeVariant(request.status)}>
                            {getStatusText(request.status)}
                          </Badge>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-8 w-8 p-0 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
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
                      
                      {/* HR Feedback */}
                      {request.hr_feedback && <div className="mt-3 p-3 bg-muted/50 rounded-md">
                          <p className="text-sm font-medium text-muted-foreground mb-1">HR Rückmeldung:</p>
                          <p className="text-sm">{request.hr_feedback}</p>
                        </div>}
                      
                      <div className="flex justify-between items-center mt-3 pt-2 border-t border-muted">
                        <p className="text-xs text-muted-foreground">
                          Eingereicht: {format(new Date(request.created_at), "dd.MM.yyyy")}
                        </p>
                        {request.status !== 'requested' && <p className="text-xs text-muted-foreground">
                            Bearbeitet: {format(new Date(request.updated_at), "dd.MM.yyyy")}
                          </p>}
                      </div>
                    </div>)}
                </div>}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}