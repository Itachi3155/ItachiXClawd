import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import TimeTrackingButtons from "@/components/time-tracking/TimeTrackingButtons";
import WorkSessionOverview from "@/components/time-tracking/WorkSessionOverview";
import { WeekProgressCard } from "@/components/time-tracking/WeekProgressCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Calendar, 
  Clock, 
  Briefcase, 
  AlertCircle, 
  CalendarDays,
  Timer,
  Umbrella,
  TrendingUp,
  ChevronRight,
  Sparkles,
  Wallet,
  Info,
  ExternalLink
} from "lucide-react";
import { useTimeTrackerWindow } from "@/hooks/useTimeTrackerWindow";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { format, startOfWeek } from "date-fns";
import { de } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { calculateAgentTotalHours } from "@/lib/utils/agentHoursCalculator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface WorkingHours {
  plus_minus_hours: number;
  remaining_vacation_days: number;
}

interface WeeklySchedule {
  id: string;
  shift_type: string;
  shift_start: string | null;
  shift_end: string | null;
  break_start: string;
  break_end: string;
  day_off: number;
  week_start: string;
  planned_large_break_start: string | null;
  planned_large_break_duration: number | null;
}

interface VacationRequest {
  id: string;
  start_date: string;
  end_date: string;
  status: 'requested' | 'approved' | 'rejected';
  reason?: string;
}

export default function AgentDashboard() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { openPopup } = useTimeTrackerWindow();
  const [loading, setLoading] = useState(true);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [workingHours, setWorkingHours] = useState<WorkingHours | null>(null);
  const [currentWeekSchedule, setCurrentWeekSchedule] = useState<WeeklySchedule | null>(null);
  const [pendingVacations, setPendingVacations] = useState<VacationRequest[]>([]);
  const [approvedVacations, setApprovedVacations] = useState<VacationRequest[]>([]);
  const [lastSalary, setLastSalary] = useState<number | null>(null);
  const [totalPlusMinus, setTotalPlusMinus] = useState<number>(0);
  const [totalPlannedHours, setTotalPlannedHours] = useState<number>(0);
  const [totalActualHours, setTotalActualHours] = useState<number>(0);
  const [employmentStartDate, setEmploymentStartDate] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchAgentData();
    }
  }, [user]);

  const fetchAgentData = async () => {
    try {
      setLoading(true);

      const { data: userRecord } = await supabase
        .from('users')
        .select('id, employment_start_date')
        .eq('auth_user_id', user?.id)
        .single();

      if (!userRecord) return;
      setAgentId(userRecord.id);
      if (userRecord.employment_start_date) {
        setEmploymentStartDate(userRecord.employment_start_date);
      }

      await Promise.all([
        fetchWorkingHours(userRecord.id),
        fetchCurrentWeekSchedule(userRecord.id),
        fetchVacationRequests(userRecord.id),
        fetchLastSalary(userRecord.id),
        fetchTotalPlusMinus(userRecord.id)
      ]);
    } catch (error) {
      console.error('Error fetching agent data:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchWorkingHours = async (agentId: string) => {
    const { data } = await supabase
      .from('working_hours')
      .select('plus_minus_hours, remaining_vacation_days')
      .eq('agent_id', agentId)
      .single();
    if (data) {
      setWorkingHours(data);
    }
  };

  const fetchCurrentWeekSchedule = async (agentId: string) => {
    const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const { data } = await supabase
      .from('weekly_schedules')
      .select('*')
      .eq('agent_id', agentId)
      .eq('week_start', weekStart)
      .maybeSingle();
    if (data) {
      setCurrentWeekSchedule(data as WeeklySchedule);
    }
  };

  const fetchVacationRequests = async (agentId: string) => {
    const { data } = await supabase
      .from('vacations')
      .select('*')
      .eq('agent_id', agentId)
      .order('created_at', { ascending: false });
    if (data) {
      setPendingVacations(data.filter(v => v.status === 'requested') as VacationRequest[]);
      setApprovedVacations(data.filter(v => v.status === 'approved') as VacationRequest[]);
    }
  };

  const fetchLastSalary = async (agentId: string) => {
    const { data } = await supabase
      .from('salary_entries')
      .select('net_salary')
      .eq('agent_id', agentId)
      .order('month', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) {
      setLastSalary(data.net_salary);
    }
  };

  const fetchTotalPlusMinus = async (agentId: string) => {
    try {
      const result = await calculateAgentTotalHours(agentId);
      setTotalPlannedHours(result.totalPlannedHours);
      setTotalActualHours(result.totalActualHours);
      setTotalPlusMinus(result.plusMinusHours);
    } catch (error) {
      console.error('Error calculating total hours:', error);
    }
  };

  const getShiftInfo = (schedule: WeeklySchedule) => {
    // Direkt die gespeicherten Zeiten verwenden
    const start = schedule.shift_start ? schedule.shift_start.slice(0, 5) : '09:00';
    const end = schedule.shift_end ? schedule.shift_end.slice(0, 5) : '17:30';
    
    // Große Pause vom Teamleiter berechnen
    let largePause: string | null = null;
    if (schedule.planned_large_break_start && schedule.planned_large_break_duration) {
      const pauseStart = schedule.planned_large_break_start.slice(0, 5);
      // Endzeit berechnen: Start + Dauer in Minuten
      const [hours, minutes] = schedule.planned_large_break_start.split(':').map(Number);
      const totalMinutes = hours * 60 + minutes + schedule.planned_large_break_duration;
      const endHours = Math.floor(totalMinutes / 60);
      const endMins = totalMinutes % 60;
      const pauseEnd = `${String(endHours).padStart(2, '0')}:${String(endMins).padStart(2, '0')}`;
      largePause = `${pauseStart} - ${pauseEnd} (${schedule.planned_large_break_duration} Min.)`;
    }
    
    return {
      label: schedule.shift_type || 'Schicht',
      start,
      end,
      largePause
    };
  };

  const getDayOfWeekName = (dayNum: number) => {
    const days = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    return days[dayNum] || '-';
  };

  const getPlusMinusColor = (hours: number) => {
    if (hours > 0) return 'text-emerald-500';
    if (hours < 0) return 'text-rose-500';
    return 'text-muted-foreground';
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="relative">
            <div className="h-12 w-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Greeting Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-primary via-[hsl(270,70%,55%)] to-accent p-6 lg:p-8 -mx-4 sm:-mx-6 lg:-mx-8">
          {/* Decorative Elements */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
          <div className="absolute bottom-0 left-1/4 w-24 h-24 bg-white/10 rounded-full blur-xl" />
          <div className="absolute top-1/2 right-1/4 w-16 h-16 bg-white/5 rounded-full blur-lg" />
          
          <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-primary-foreground/80 text-sm font-medium mb-1">
                {format(new Date(), 'EEEE, d. MMMM yyyy', { locale: de })}
              </p>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-primary-foreground">
                Hallo, {profile?.name?.split(' ')[0] || 'Agent'}!
              </h1>
            </div>
            
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20">
                <Clock className="h-4 w-4 text-primary-foreground/80" />
                <span className="text-sm font-medium text-primary-foreground">
                  {format(new Date(), 'HH:mm', { locale: de })} Uhr
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Plus/Minus Stunden */}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Card className="group relative overflow-hidden hover:shadow-lg transition-all duration-300 border-border/50 cursor-help">
                  <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  <CardContent className="p-4 lg:p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                        <Timer className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex items-center gap-1">
                        <Info className="h-3 w-3 text-muted-foreground" />
                        <TrendingUp className={`h-4 w-4 ${getPlusMinusColor(totalPlusMinus)}`} />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
                      Plus/Minus Gesamt
                      {employmentStartDate && (
                        <span className="normal-case ml-1">
                          (seit {format(new Date(employmentStartDate), 'dd.MM.yy')})
                        </span>
                      )}
                    </p>
                    <p className={`text-2xl font-bold ${getPlusMinusColor(totalPlusMinus)}`}>
                      {totalPlusMinus >= 0 ? '+' : ''}{totalPlusMinus}h
                    </p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                <div className="space-y-2 text-sm">
                  <p className="font-medium">Stundenberechnung seit Arbeitsbeginn</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <span className="text-muted-foreground">Soll-Stunden:</span>
                    <span className="font-medium">{totalPlannedHours}h</span>
                    <span className="text-muted-foreground">Ist-Stunden:</span>
                    <span className="font-medium">{totalActualHours}h</span>
                    <span className="text-muted-foreground">Differenz:</span>
                    <span className={`font-medium ${getPlusMinusColor(totalPlusMinus)}`}>
                      {totalPlusMinus >= 0 ? '+' : ''}{totalPlusMinus}h
                    </span>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          {/* Urlaubstage */}
          <Card className="group relative overflow-hidden hover:shadow-lg transition-all duration-300 border-border/50">
            <div className="absolute inset-0 bg-gradient-to-br from-accent/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <CardContent className="p-4 lg:p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="h-10 w-10 rounded-xl bg-accent/10 flex items-center justify-center">
                  <Umbrella className="h-5 w-5 text-accent" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Urlaubstage</p>
              <p className="text-2xl font-bold text-foreground">
                {workingHours?.remaining_vacation_days || 0}
              </p>
            </CardContent>
          </Card>

          {/* Offene Anträge */}
          <Card className="group relative overflow-hidden hover:shadow-lg transition-all duration-300 border-border/50">
            <div className="absolute inset-0 bg-gradient-to-br from-warning/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <CardContent className="p-4 lg:p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="h-10 w-10 rounded-xl bg-warning/10 flex items-center justify-center">
                  <AlertCircle className="h-5 w-5 text-warning" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Offene Anträge</p>
              <p className="text-2xl font-bold text-foreground">
                {pendingVacations.length}
              </p>
            </CardContent>
          </Card>

          {/* Letztes Gehalt */}
          <Card 
            className="group relative overflow-hidden hover:shadow-lg transition-all duration-300 border-border/50 cursor-pointer"
            onClick={() => navigate('/my-salary')}
          >
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <CardContent className="p-4 lg:p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                  <Wallet className="h-5 w-5 text-emerald-600" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Letztes Gehalt</p>
              <p className="text-2xl font-bold text-foreground">
                {lastSalary !== null ? `${lastSalary.toLocaleString('de-DE', { minimumFractionDigits: 2 })} €` : '-'}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Wochenplan - Spans 2 columns on large screens */}
          <Card className="lg:col-span-2 overflow-hidden">
            <CardHeader className="border-b border-border/50 bg-muted/30">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-3 text-lg">
                  <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                    <Calendar className="h-4 w-4 text-primary-foreground" />
                  </div>
                  Wochenplan
                </CardTitle>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => navigate('/agent-schedule')}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Details
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-5">
              {currentWeekSchedule ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-primary/5 via-accent/5 to-primary/5 border border-primary/10">
                    <div>
                      <p className="text-sm text-muted-foreground">Deine Schicht</p>
                      <p className="text-lg font-semibold text-foreground">
                        {getShiftInfo(currentWeekSchedule).label}
                      </p>
                    </div>
                    <Badge variant="secondary" className="text-sm px-3 py-1">
                      {getShiftInfo(currentWeekSchedule).start} - {getShiftInfo(currentWeekSchedule).end}
                    </Badge>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-muted/50 border border-border/50">
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Große Pause</p>
                      <p className="text-base font-medium text-foreground">
                        {getShiftInfo(currentWeekSchedule).largePause || 'Nicht geplant'}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-muted/50 border border-border/50">
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Freier Tag</p>
                      <p className="text-base font-medium text-foreground">
                        {getDayOfWeekName(currentWeekSchedule.day_off)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="h-14 w-14 rounded-2xl bg-muted flex items-center justify-center mb-4">
                    <CalendarDays className="h-7 w-7 text-muted-foreground" />
                  </div>
                  <p className="text-muted-foreground text-sm">
                    Kein Dienstplan für diese Woche
                  </p>
                  <Button 
                    variant="link" 
                    size="sm" 
                    onClick={() => navigate('/agent-schedule')}
                    className="mt-2"
                  >
                    Zur Planungsansicht
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Schnellaktionen */}
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-border/50 bg-muted/30">
              <CardTitle className="flex items-center gap-3 text-lg">
                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-accent to-primary flex items-center justify-center">
                  <Sparkles className="h-4 w-4 text-primary-foreground" />
                </div>
                Schnellaktionen
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <Button 
                className="w-full justify-start gap-3 h-12" 
                variant="outline"
                onClick={() => navigate('/vacation-request')}
              >
                <div className="h-8 w-8 rounded-lg bg-accent/10 flex items-center justify-center">
                  <Briefcase className="h-4 w-4 text-accent" />
                </div>
                <span>Urlaub beantragen</span>
              </Button>
              
              <Button 
                className="w-full justify-start gap-3 h-12" 
                variant="outline"
                onClick={() => navigate('/agent-schedule')}
              >
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Calendar className="h-4 w-4 text-primary" />
                </div>
                <span>Dienstplan anzeigen</span>
              </Button>
              <Button 
                className="w-full justify-start gap-3 h-12" 
                variant="outline"
                onClick={() => navigate('/work-history')}
              >
                <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </div>
                <span>Arbeitshistorie</span>
              </Button>

              <Button 
                className="w-full justify-start gap-3 h-12 border-primary/30 hover:border-primary" 
                variant="outline"
                onClick={openPopup}
              >
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <ExternalLink className="h-4 w-4 text-primary" />
                </div>
                <span>Zeiterfassung Pop-up</span>
              </Button>

              {pendingVacations.length > 0 && (
                <div className="p-3 rounded-lg bg-warning/10 border border-warning/20 mt-4">
                  <div className="flex items-center gap-2 text-warning text-sm font-medium">
                    <AlertCircle className="h-4 w-4" />
                    <span>{pendingVacations.length} offene Anträge</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Wochenfortschritt - nach Wochenplan und Schnellaktionen */}
        <WeekProgressCard />

        {/* Time Tracking Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <TimeTrackingButtons />
        </div>

        {/* Work Session Overview */}
        <WorkSessionOverview />
      </div>
    </DashboardLayout>
  );
}
