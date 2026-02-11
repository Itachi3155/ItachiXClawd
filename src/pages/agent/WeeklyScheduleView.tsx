import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { WeeklyScheduleCalendar } from "@/components/weekly-schedule/WeeklyScheduleCalendar";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { CalendarIcon, ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { format, addWeeks, startOfWeek, isAfter, isBefore } from "date-fns";
import { de } from "date-fns/locale";

interface WeeklySchedule {
  id: string;
  agent_id: string;
  week_start: string;
  shift_type: 'Frühschicht' | 'Mittelschicht' | 'Spätschicht' | 'Manuell' | 'Nachtschicht' | 'Wochenende' | 'Teilzeit_4h' | 'Teilzeit_6h';
  break_start: string;
  break_end: string;
  day_off: number;
  planned_large_break_start?: string | null;
  planned_large_break_duration?: number | null;
}

export default function WeeklyScheduleView() {
  const { user } = useAuth();
  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null);
  const [currentWeek, setCurrentWeek] = useState(() => 
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [loading, setLoading] = useState(true);
  const [availableWeeks, setAvailableWeeks] = useState<Date[]>([]);

  useEffect(() => {
    if (user) {
      fetchAvailableWeeks();
      fetchSchedule();
    }
  }, [user, currentWeek]);

  // Realtime-Subscription für weekly_schedules-Updates
  useEffect(() => {
    if (!user) return;

    const setupRealtimeSubscription = async () => {
      const { data: userRecord } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user?.id)
        .single();

      if (!userRecord) return;

      const channel = supabase
        .channel('weekly-schedule-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'weekly_schedules',
            filter: `agent_id=eq.${userRecord.id}`
          },
          (payload) => {
            console.log('Schedule updated:', payload);
            fetchSchedule();
            fetchAvailableWeeks();
            toast({
              title: "Dienstplan aktualisiert",
              description: "Ihr Dienstplan wurde von einem Teamleiter geändert.",
            });
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    };

    setupRealtimeSubscription();
  }, [user]);

  const fetchAvailableWeeks = async () => {
    try {
      const { data: userRecord } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user?.id)
        .single();

      if (!userRecord) return;

      // Get all weeks where agent has schedules (current and future only)
      const today = new Date();
      const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
      
      const { data: schedulesData, error } = await supabase
        .from('weekly_schedules')
        .select('week_start')
        .eq('agent_id', userRecord.id)
        .gte('week_start', format(currentWeekStart, 'yyyy-MM-dd'))
        .order('week_start');

      if (error) throw error;

      const weeks = schedulesData?.map(s => new Date(s.week_start)) || [];
      setAvailableWeeks(weeks);
    } catch (error) {
      console.error('Error fetching available weeks:', error);
    }
  };

  const fetchSchedule = async () => {
    try {
      setLoading(true);
      
      const { data: userRecord } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user?.id)
        .single();

      if (!userRecord) return;

      const weekStartStr = format(currentWeek, 'yyyy-MM-dd');
      const { data: scheduleData, error } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('agent_id', userRecord.id)
        .eq('week_start', weekStartStr)
        .maybeSingle();
      
      if (error) throw error;
      
      setSchedule(scheduleData as WeeklySchedule | null);
    } catch (error) {
      console.error('Error fetching schedule:', error);
      toast({
        title: "Fehler",
        description: "Dienstplan konnte nicht geladen werden.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const navigateWeek = (direction: 'prev' | 'next') => {
    const newWeek = addWeeks(currentWeek, direction === 'next' ? 1 : -1);
    setCurrentWeek(newWeek);
  };

  const canNavigatePrevious = () => {
    const previousWeek = addWeeks(currentWeek, -1);
    const today = new Date();
    const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
    
    return !isBefore(previousWeek, currentWeekStart) && 
           availableWeeks.some(week => 
             format(week, 'yyyy-MM-dd') === format(previousWeek, 'yyyy-MM-dd')
           );
  };

  const canNavigateNext = () => {
    const nextWeek = addWeeks(currentWeek, 1);
    return availableWeeks.some(week => 
      format(week, 'yyyy-MM-dd') === format(nextWeek, 'yyyy-MM-dd')
    );
  };

  const getCurrentWeekStatus = () => {
    const today = new Date();
    const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
    
    if (format(currentWeek, 'yyyy-MM-dd') === format(currentWeekStart, 'yyyy-MM-dd')) {
      return 'Aktuelle Woche';
    } else if (isAfter(currentWeek, currentWeekStart)) {
      return 'Zukünftige Woche';
    } else {
      return 'Vergangene Woche';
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
      <div className="space-y-6">
        <AgentPageHeader
          icon={Calendar}
          title="Dein Dienstplan"
          subtitle="Übersicht über deine geplanten Arbeitszeiten"
        />

        {/* Week Navigation */}
        <Card className="border border-border/50 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-background via-card to-background/95">
          <CardHeader className="border-b border-border/50 bg-gradient-to-r from-slate-50/50 via-slate-50/30 to-slate-50/50 dark:from-slate-800/50 dark:via-slate-800/30 dark:to-slate-800/50 p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <CardTitle className="flex items-center space-x-3 text-foreground text-base sm:text-lg">
                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                  <CalendarIcon className="h-4 w-4 text-primary-foreground" />
                </div>
                <span>Wochenauswahl</span>
              </CardTitle>
              <div className="flex items-center justify-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigateWeek('prev')}
                  disabled={!canNavigatePrevious()}
                  className="hover:scale-105 transition-transform duration-200"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="text-center px-4 py-2 rounded-lg bg-gradient-to-br from-blue-50/50 via-purple-50/50 to-indigo-50/50 dark:from-blue-950/20 dark:via-purple-950/20 dark:to-indigo-950/20 border border-blue-200/50 dark:border-blue-800/50">
                  <div className="text-sm font-semibold bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent">
                    {format(currentWeek, 'dd. MMM yyyy', { locale: de })}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {getCurrentWeekStatus()}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigateWeek('next')}
                  disabled={!canNavigateNext()}
                  className="hover:scale-105 transition-transform duration-200"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Schedule Display */}
        {schedule ? (
          <div className="space-y-4">
            <WeeklyScheduleCalendar
              schedules={[schedule]}
              agents={[{ id: schedule.agent_id, name: 'Mein Plan' }]}
              weekStart={currentWeek}
              isTeamleader={false}
            />
          </div>
        ) : (
          <Card className="border border-border/50 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-background via-card to-background/95">
            <CardContent className="text-center py-12">
              <div className="p-4 rounded-full bg-gradient-to-br from-blue-100 to-purple-100 dark:from-blue-900/30 dark:to-purple-900/30 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
                <CalendarIcon className="h-8 w-8 text-blue-600 dark:text-blue-400" />
              </div>
              <h3 className="text-lg font-semibold mb-2 bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent">
                Kein Dienstplan verfügbar
              </h3>
              <p className="text-muted-foreground">
                Für diese Woche wurde noch kein Dienstplan von Ihrem Teamleiter erstellt.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Available Weeks Info */}
        {availableWeeks.length > 0 && (
          <Card className="border border-border/50 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-background via-card to-background/95">
            <CardHeader className="border-b border-border/50 bg-gradient-to-r from-slate-50/50 via-slate-50/30 to-slate-50/50 dark:from-slate-800/50 dark:via-slate-800/30 dark:to-slate-800/50 p-4 sm:p-6">
              <CardTitle className="flex items-center space-x-3 text-foreground text-base">
                <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500/10 to-purple-500/10">
                  <CalendarIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                <span>Verfügbare Wochen</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div className="flex flex-wrap gap-2">
                {availableWeeks.map((week, index) => {
                  const isCurrentWeek = format(week, 'yyyy-MM-dd') === format(currentWeek, 'yyyy-MM-dd');
                  return (
                    <Button
                      key={index}
                      variant={isCurrentWeek ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentWeek(week)}
                      className={`transition-all duration-200 hover:scale-105 ${
                        isCurrentWeek 
                          ? 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-lg' 
                          : 'hover:bg-gradient-to-r hover:from-blue-50 hover:to-purple-50 dark:hover:from-blue-950/20 dark:hover:to-purple-950/20 border-blue-200/50 dark:border-blue-800/50'
                      }`}
                    >
                      {format(week, 'dd.MM.yy')}
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}