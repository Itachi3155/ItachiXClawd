import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/hooks/useAuth';
import { useWorkSessions } from '@/hooks/useWorkSessions';
import { useWorkSessionSync } from '@/hooks/useWorkSessionSync';
import { useWeeklyPlan } from '@/hooks/useWeeklyPlan';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO, eachDayOfInterval, getDaysInMonth } from 'date-fns';
import { de } from 'date-fns/locale';
import { formatInTimeZone } from 'date-fns-tz';
import { Clock, Calendar, TrendingUp, Play, Pause, CalendarIcon } from 'lucide-react';
import { PauseHistoryCard } from '@/components/time-tracking/PauseHistoryCard';
import { WorkSession } from '@/types';
import { cn } from '@/lib/utils';

export default function WorkSessionOverview() {
  const { user } = useAuth();
  const { sessions, loading } = useWorkSessions();
  const { currentSession } = useWorkSessionSync();
  const { plannedDays, loading: planLoading } = useWeeklyPlan();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());

  // Timer für Live-Updates
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const getStatusBadge = (status: string) => {
    const variants = {
      'logged_in': { variant: 'default' as const, text: 'Arbeitet' },
      'working': { variant: 'default' as const, text: 'Arbeitet' },
      'pause_small': { variant: 'secondary' as const, text: 'Kleine Pause' },
      'pause_large': { variant: 'outline' as const, text: 'Große Pause' },
      'finished': { variant: 'outline' as const, text: 'Beendet' },
      'logged_out': { variant: 'destructive' as const, text: 'Ausgestempelt' }
    };

    const config = variants[status as keyof typeof variants] || variants.logged_out;
    return <Badge variant={config.variant}>{config.text}</Badge>;
  };

  const formatTime = (timeString: string | null) => {
    if (!timeString) return '-';
    return formatInTimeZone(parseISO(timeString), 'Europe/Berlin', 'HH:mm', { locale: de });
  };

  const formatHours = (hours: number) => {
    if (!hours) return '0:00';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}:${m.toString().padStart(2, '0')}`;
  };

  // Kombiniere geplante Tage mit tatsächlichen Sessions für die Woche
  const getCombinedWeeklySessions = () => {
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    const weekEnd = endOfWeek(new Date(), { weekStartsOn: 1 });
    
    // Filter sessions für diese Woche
    const weeklySessions = sessions.filter(session => {
      const sessionDate = new Date(session.date);
      return sessionDate >= weekStart && sessionDate <= weekEnd;
    });

    // Erstelle Map von Sessions nach Datum
    const sessionsByDate = new Map<string, WorkSession>();
    weeklySessions.forEach(session => {
      sessionsByDate.set(session.date, session);
    });

    // Kombiniere geplante Tage mit Sessions
    return plannedDays.map(plannedDay => {
      const existingSession = sessionsByDate.get(plannedDay.date);
      
      if (existingSession) {
        // Wenn Session existiert, überschreibe planned_hours mit Planwert
        return {
          ...existingSession,
          planned_hours: plannedDay.planned_hours,
          planned_start: plannedDay.shift_start,
          planned_end: plannedDay.shift_end,
        };
      } else {
        // Wenn keine Session existiert, erstelle Platzhalter-Session
        return {
          id: `planned-${plannedDay.date}`,
          date: plannedDay.date,
          agent_id: '',
          project_id: '',
          status: 'logged_out', // Verwende 'logged_out' für nicht gestartete Tage
          start_time: null,
          end_time: null,
          planned_hours: plannedDay.planned_hours,
          planned_start: plannedDay.shift_start,
          planned_end: plannedDay.shift_end,
          gross_hours: 0,
          net_hours: 0,
          delta_hours: -plannedDay.planned_hours,
          pause_small_total_minutes: 0,
          pause_large_total_minutes: 0,
          pause_small_start: null,
          pause_small_end: null,
          pause_large_start: null,
          pause_large_end: null,
          current_pause_start: null,
          small_pauses: [],
          large_pauses: [],
          created_at: plannedDay.date,
          updated_at: plannedDay.date,
        } as WorkSession & { planned_start: string | null; planned_end: string | null };
      }
    }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  };

  const getMonthlySessions = () => {
    const monthStart = startOfMonth(selectedMonth);
    const monthEnd = endOfMonth(selectedMonth);
    
    // Alle Tage des Monats generieren
    const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
    
    // Map von Sessions nach Datum
    const sessionsByDate = new Map<string, WorkSession>();
    sessions.forEach(session => {
      const sessionDate = new Date(session.date);
      if (sessionDate >= monthStart && sessionDate <= monthEnd) {
        sessionsByDate.set(session.date, session);
      }
    });
    
    // Map von geplanten Tagen nach Datum
    const plannedByDate = new Map<string, typeof plannedDays[0]>();
    plannedDays.forEach(day => {
      plannedByDate.set(day.date, day);
    });
    
    // Kombiniere alle Tage
    return daysInMonth.map(day => {
      const dateStr = format(day, 'yyyy-MM-dd');
      const existingSession = sessionsByDate.get(dateStr);
      const plannedDay = plannedByDate.get(dateStr);
      
      if (existingSession) {
        return {
          ...existingSession,
          planned_hours: plannedDay?.planned_hours || existingSession.planned_hours,
          planned_start: plannedDay?.shift_start || null,
          planned_end: plannedDay?.shift_end || null,
        };
      } else {
        // Platzhalter für nicht gearbeitete Tage
        return {
          id: `planned-${dateStr}`,
          date: dateStr,
          agent_id: '',
          project_id: '',
          status: 'logged_out',
          start_time: null,
          end_time: null,
          planned_hours: plannedDay?.planned_hours || 0,
          planned_start: plannedDay?.shift_start || null,
          planned_end: plannedDay?.shift_end || null,
          gross_hours: 0,
          net_hours: 0,
          productive_hours: 0,
          delta_hours: -(plannedDay?.planned_hours || 0),
          pause_small_total_minutes: 0,
          pause_large_total_minutes: 0,
          pause_small_start: null,
          pause_small_end: null,
          pause_large_start: null,
          pause_large_end: null,
          current_pause_start: null,
          small_pauses: [],
          large_pauses: [],
          created_at: dateStr,
          updated_at: dateStr,
        } as WorkSession & { planned_start: string | null; planned_end: string | null };
      }
    });
  };

  const calculateTotals = (sessions: WorkSession[]) => {
    return sessions.reduce((acc, session) => {
      acc.grossHours += session.gross_hours || 0;
      acc.netHours += session.net_hours || 0;
      acc.plannedHours += session.planned_hours || 0;
      acc.deltaHours += session.delta_hours || 0;
      acc.productiveHours += session.productive_hours || 0;
      acc.smallPauses += session.pause_small_total_minutes || 0;
      acc.largePauses += session.pause_large_total_minutes || 0;
      
      return acc;
    }, { grossHours: 0, netHours: 0, plannedHours: 0, deltaHours: 0, productiveHours: 0, smallPauses: 0, largePauses: 0 });
  };

  const combinedWeeklySessions = getCombinedWeeklySessions();
  const monthlySessions = getMonthlySessions();
  const weeklyTotals = calculateTotals(combinedWeeklySessions as any);
  const monthlyTotals = calculateTotals(monthlySessions as any);

  const getDeltaColor = (delta: number) => {
    if (delta > 0) return 'text-green-600';
    if (delta < 0) return 'text-red-600';
    return 'text-muted-foreground';
  };

  const getDeltaIcon = (delta: number) => {
    if (delta > 0) return '+';
    if (delta < 0) return '';
    return '±';
  };

  // Live Timer Funktionen - Berechne Pausenzeiten aus JSONB Arrays
  const getSmallPauseTime = () => {
    if (!currentSession) return '0:00:00';
    
    // NUR abgeschlossene Pausen zählen (end !== null)
    let totalMinutes = (currentSession.small_pauses || [])
      .filter(pause => pause.end !== null)
      .reduce((acc, pause) => {
        const start = new Date(pause.start);
        const end = new Date(pause.end);
        return acc + (end.getTime() - start.getTime()) / (1000 * 60);
      }, 0);
    
    // Aktive Pause separat hinzufügen
    if (currentSession.status === 'pause_small' && currentSession.current_pause_start) {
      const currentPauseMinutes = (currentTime.getTime() - new Date(currentSession.current_pause_start).getTime()) / (1000 * 60);
      totalMinutes += currentPauseMinutes;
    }
    
    return formatMinutesToTime(totalMinutes);
  };

  const getLargePauseTime = () => {
    if (!currentSession) return '0:00:00';
    
    // NUR abgeschlossene Pausen zählen (end !== null)
    let totalMinutes = (currentSession.large_pauses || [])
      .filter(pause => pause.end !== null)
      .reduce((acc, pause) => {
        const start = new Date(pause.start);
        const end = new Date(pause.end);
        return acc + (end.getTime() - start.getTime()) / (1000 * 60);
      }, 0);
    
    // Aktive Pause separat hinzufügen
    if (currentSession.status === 'pause_large' && currentSession.current_pause_start) {
      const currentPauseMinutes = (currentTime.getTime() - new Date(currentSession.current_pause_start).getTime()) / (1000 * 60);
      totalMinutes += currentPauseMinutes;
    }
    
    return formatMinutesToTime(totalMinutes);
  };

  const formatMinutesToTime = (minutes: number) => {
    const totalSeconds = Math.floor(minutes * 60);
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    return `${hours}:${mins.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const getProductiveTime = () => {
    if (!currentSession || !currentSession.start_time) return '0:00:00';
    
    // Wenn ausgestempelt, zeige finale Zeit ohne weitere Updates
    if (currentSession.status === 'logged_out' && currentSession.end_time) {
      const startTime = new Date(currentSession.start_time);
      const endTime = new Date(currentSession.end_time);
      const totalWorkMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
      
      // Ziehe alle Pausenzeiten aus JSONB Arrays ab (nur abgeschlossene)
      const totalPauseMinutes = (currentSession.small_pauses || [])
        .filter(pause => pause.end !== null)
        .reduce((acc, pause) => {
          const start = new Date(pause.start);
          const end = new Date(pause.end);
          return acc + (end.getTime() - start.getTime()) / (1000 * 60);
        }, 0) + (currentSession.large_pauses || [])
        .filter(pause => pause.end !== null)
        .reduce((acc, pause) => {
          const start = new Date(pause.start);
          const end = new Date(pause.end);
          return acc + (end.getTime() - start.getTime()) / (1000 * 60);
        }, 0);
      
      const productiveMinutes = Math.max(0, totalWorkMinutes - totalPauseMinutes);
      return formatMinutesToTime(productiveMinutes);
    }
    
    // Berechne aktuelle produktive Arbeitszeit
    const startTime = new Date(currentSession.start_time);
    const currentWorkMinutes = (currentTime.getTime() - startTime.getTime()) / (1000 * 60);
    
    // Berechne alle Pausenzeiten aus JSONB Arrays (nur abgeschlossene)
    let totalPauseMinutes = (currentSession.small_pauses || [])
      .filter(pause => pause.end !== null)
      .reduce((acc, pause) => {
        const start = new Date(pause.start);
        const end = new Date(pause.end);
        return acc + (end.getTime() - start.getTime()) / (1000 * 60);
      }, 0);
    
    totalPauseMinutes += (currentSession.large_pauses || [])
      .filter(pause => pause.end !== null)
      .reduce((acc, pause) => {
        const start = new Date(pause.start);
        const end = new Date(pause.end);
        return acc + (end.getTime() - start.getTime()) / (1000 * 60);
      }, 0);
    
    // Wenn gerade in Pause, addiere die aktuelle Pausenzeit
    if (currentSession.current_pause_start && 
        (currentSession.status === 'pause_small' || currentSession.status === 'pause_large')) {
      const currentPauseMinutes = (currentTime.getTime() - new Date(currentSession.current_pause_start).getTime()) / (1000 * 60);
      totalPauseMinutes += currentPauseMinutes;
    }
    
    const productiveMinutes = Math.max(0, currentWorkMinutes - totalPauseMinutes);
    return formatMinutesToTime(productiveMinutes);
  };

  const formatTimeWithSeconds = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);
    
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  if (loading || planLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Tracking Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Eingestempelt Heute */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Eingestempelt Heute</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {currentSession?.start_time 
                ? formatTime(currentSession.start_time)
                : 'Nicht eingestempelt'
              }
            </div>
            <p className="text-xs text-muted-foreground">
              Arbeitsbeginn
            </p>
            <div className="text-sm text-muted-foreground mt-1">
              {currentSession ? getStatusBadge(currentSession.status) : '-'}
            </div>
          </CardContent>
        </Card>

        {/* Pause Klein */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pause Klein</CardTitle>
            <Pause className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {getSmallPauseTime()}
            </div>
            <p className="text-xs text-muted-foreground">
              Kleine Pause genutzt
            </p>
            <div className="text-sm text-muted-foreground mt-1">
              {currentSession?.status === 'pause_small' ? (
                <span className="text-orange-500 animate-pulse">● Aktiv</span>
              ) : (
                'Inaktiv'
              )}
            </div>
          </CardContent>
        </Card>

        {/* Pause Groß */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pause Groß</CardTitle>
            <Pause className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {getLargePauseTime()}
            </div>
            <p className="text-xs text-muted-foreground">
              Große Pause genutzt
            </p>
            <div className="text-sm text-muted-foreground mt-1">
              {currentSession?.status === 'pause_large' ? (
                <span className="text-red-500 animate-pulse">● Aktiv</span>
              ) : (
                'Inaktiv'
              )}
            </div>
          </CardContent>
        </Card>

        {/* Tages Produktivität */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tages Produktivität</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {getProductiveTime()}
            </div>
            <p className="text-xs text-muted-foreground">
              Produktive Arbeitszeit
            </p>
            <div className="text-sm text-muted-foreground mt-1">
              {currentSession?.status === 'working' ? (
                <span className="text-green-500 animate-pulse">● Produktiv</span>
              ) : (
                'Pausiert'
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pause History */}
      {currentSession?.id && (
        <PauseHistoryCard 
          sessionId={currentSession.id} 
          agentId={currentSession.agent_id} 
        />
      )}

      {/* Detailed View */}
      <Card>
        <CardHeader>
          <CardTitle>Arbeitszeit-Übersicht</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="week" className="w-full">
            <TabsList>
              <TabsTrigger value="week">Diese Woche</TabsTrigger>
              <TabsTrigger value="month">Monat</TabsTrigger>
            </TabsList>

            <TabsContent value="week" className="space-y-4">
              <WorkSessionTable sessions={combinedWeeklySessions as any} />
            </TabsContent>

            <TabsContent value="month" className="space-y-4">
              {/* Kalender für Monatswahl */}
              <div className="flex justify-start">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-[280px] justify-start text-left font-normal",
                        !selectedMonth && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {selectedMonth ? format(selectedMonth, 'MMMM yyyy', { locale: de }) : <span>Monat wählen</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                      mode="single"
                      selected={selectedMonth}
                      onSelect={(date) => date && setSelectedMonth(date)}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <WorkSessionTable sessions={monthlySessions as any} showTotals />
            </TabsContent>

          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

function WeekProgressBar({ sessions }: { sessions: WorkSession[] }) {
  // Berechne gesamte geplante Stunden
  const totalPlannedHours = sessions.reduce((sum, session) => {
    return sum + (session.planned_hours || 0);
  }, 0);

  // Berechne tatsächlich gearbeitete Stunden (net_hours aus DB)
  const totalWorkedHours = sessions.reduce((sum, session) => {
    return sum + (session.net_hours || 0);
  }, 0);

  // Berechne Prozentsatz
  const percentage = totalPlannedHours > 0 
    ? Math.min(100, Math.round((totalWorkedHours / totalPlannedHours) * 100))
    : 0;

  // Berechne Differenz
  const difference = totalWorkedHours - totalPlannedHours;
  
  const formatHours = (hours: number) => {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}:${m.toString().padStart(2, '0')}`;
  };

  const getDifferenceColor = () => {
    if (difference > 0) return 'text-green-600';
    if (difference < 0) return 'text-red-600';
    return 'text-muted-foreground';
  };

  const getProgressBarColor = () => {
    if (percentage >= 100) return 'bg-green-500';
    if (percentage >= 80) return 'bg-blue-500';
    if (percentage >= 50) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  return (
    <div className="space-y-4">
      {/* Zahlen-Übersicht */}
      <div className="grid grid-cols-3 gap-4">
        <div className="text-center">
          <div className="text-sm text-muted-foreground">Soll-Stunden</div>
          <div className="text-2xl font-bold text-foreground">
            {formatHours(totalPlannedHours)}
          </div>
        </div>
        <div className="text-center">
          <div className="text-sm text-muted-foreground">Ist-Stunden</div>
          <div className="text-2xl font-bold text-primary">
            {formatHours(totalWorkedHours)}
          </div>
        </div>
        <div className="text-center">
          <div className="text-sm text-muted-foreground">Differenz</div>
          <div className={`text-2xl font-bold ${getDifferenceColor()}`}>
            {difference >= 0 ? '+' : ''}{formatHours(Math.abs(difference))}
          </div>
        </div>
      </div>

      {/* Fortschrittsbalken */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Fortschritt</span>
          <span className="font-medium">{percentage}%</span>
        </div>
        <div className="h-4 w-full bg-secondary rounded-full overflow-hidden">
          <div 
            className={`h-full ${getProgressBarColor()} transition-all duration-500 ease-out`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>

      {/* Tagesübersicht */}
      <div className="grid grid-cols-7 gap-2 mt-4">
        {sessions.map((session) => {
          const isToday = session.date === format(new Date(), 'yyyy-MM-dd');
          const hasWorked = session.start_time !== null;
          const isDayOff = session.planned_hours === 0;
          
          return (
            <div 
              key={session.id}
              className={`text-center p-2 rounded-lg border ${
                isToday ? 'border-primary bg-primary/5' : 'border-border'
              }`}
            >
              <div className="text-xs text-muted-foreground mb-1">
                {format(new Date(session.date), 'EEE', { locale: de })}
              </div>
              <div className={`text-xs font-medium ${
                isDayOff ? 'text-gray-400' :
                hasWorked ? 'text-green-600' : 'text-orange-500'
              }`}>
                {isDayOff ? 'Frei' : hasWorked ? '✓' : '−'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WorkSessionTable({ sessions, showTotals = false }: { sessions: WorkSession[]; showTotals?: boolean }) {
  const formatTime = (timeString: string | null) => {
    if (!timeString) return '-';
    return format(new Date(timeString), 'HH:mm', { locale: de });
  };

  const formatHours = (hours: number) => {
    if (!hours) return '0:00';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}:${m.toString().padStart(2, '0')}`;
  };

  const calculateProductiveHours = (session: WorkSession) => {
    // Nutze zentrale DB-Berechnung
    return session.productive_hours || 0;
  };
  
  const formatMinutesToHours = (minutes: number) => {
    if (!minutes) return '0:00';
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}:${mins.toString().padStart(2, '0')}`;
  };

  const getDeltaColor = (delta: number) => {
    if (delta > 0) return 'text-green-600';
    if (delta < 0) return 'text-red-600';
    return 'text-muted-foreground';
  };

  const getDeltaIcon = (delta: number) => {
    if (delta > 0) return '+';
    if (delta < 0) return '';
    return '±';
  };

  const getStatusBadge = (session: WorkSession) => {
    const sessionDate = new Date(session.date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    sessionDate.setHours(0, 0, 0, 0);
    const isPast = sessionDate < today;
    
    // Für geplante Tage ohne Session
    if (!session.start_time && session.planned_hours > 0) {
      // Wenn in der Vergangenheit und nicht gearbeitet -> "Nicht erschienen"
      if (isPast) {
        return <Badge variant="destructive" className="bg-red-50 text-red-700 border-red-300">Nicht erschienen</Badge>;
      }
      // Wenn Zukunft oder Heute -> "Geplant"
      return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">Geplant</Badge>;
    }
    
    // Für freie Tage
    if (!session.start_time && session.planned_hours === 0) {
      return <Badge variant="secondary" className="bg-gray-100 text-gray-600">Frei</Badge>;
    }

    const variants = {
      'working': { variant: 'default' as const, text: 'Arbeitet' },
      'pause_small': { variant: 'secondary' as const, text: 'Kleine Pause' },
      'pause_large': { variant: 'outline' as const, text: 'Große Pause' },
      'logged_out': { variant: 'destructive' as const, text: 'Ausgestempelt' }
    };

    const config = variants[session.status as keyof typeof variants] || variants.logged_out;
    return <Badge variant={config.variant}>{config.text}</Badge>;
  };

  // Berechne Gesamtsummen
  const totals = showTotals ? {
    plannedHours: sessions.reduce((sum, s) => sum + (s.planned_hours || 0), 0),
    netHours: sessions.reduce((sum, s) => sum + (s.net_hours || 0), 0),
    productiveHours: sessions.reduce((sum, s) => sum + (s.productive_hours || 0), 0),
    deltaHours: sessions.reduce((sum, s) => sum + (s.delta_hours || 0), 0),
    smallPauses: sessions.reduce((sum, s) => sum + (s.pause_small_total_minutes || 0), 0),
    largePauses: sessions.reduce((sum, s) => sum + (s.pause_large_total_minutes || 0), 0),
  } : null;

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Datum</TableHead>
            <TableHead>Plan Start</TableHead>
            <TableHead>Beginn</TableHead>
            <TableHead>Plan Ende</TableHead>
            <TableHead>Ende</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Soll</TableHead>
            <TableHead>Ist</TableHead>
            <TableHead>Produktivität</TableHead>
            <TableHead>Differenz</TableHead>
            <TableHead>Pause Klein</TableHead>
            <TableHead>Pause Groß</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.length === 0 ? (
            <TableRow>
              <TableCell colSpan={12} className="text-center text-muted-foreground">
                Keine Arbeitssitzungen gefunden
              </TableCell>
            </TableRow>
          ) : (
            sessions.map((session) => {
              const extSession = session as WorkSession & { planned_start?: string | null; planned_end?: string | null };
              const plannedStart = extSession.planned_start;
              const plannedEnd = extSession.planned_end;
              
              // Berechne ob Agent zu spät kam oder zu früh ging
              const actualStartTime = session.start_time ? new Date(session.start_time) : null;
              const actualEndTime = session.end_time ? new Date(session.end_time) : null;
              
              const isLateStart = plannedStart && actualStartTime && 
                actualStartTime.getHours() * 60 + actualStartTime.getMinutes() > 
                parseInt(plannedStart.split(':')[0]) * 60 + parseInt(plannedStart.split(':')[1]);
              
              const isEarlyEnd = plannedEnd && actualEndTime && 
                actualEndTime.getHours() * 60 + actualEndTime.getMinutes() < 
                parseInt(plannedEnd.split(':')[0]) * 60 + parseInt(plannedEnd.split(':')[1]);
              
              return (
                <TableRow key={session.id}>
                  <TableCell>
                    {format(new Date(session.date), 'dd.MM.yyyy', { locale: de })}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {plannedStart ? plannedStart.slice(0, 5) : '-'}
                  </TableCell>
                  <TableCell className={isLateStart ? 'text-orange-600 font-medium' : ''}>
                    {formatTime(session.start_time)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {plannedEnd ? plannedEnd.slice(0, 5) : '-'}
                  </TableCell>
                  <TableCell className={isEarlyEnd ? 'text-orange-600 font-medium' : ''}>
                    {formatTime(session.end_time)}
                  </TableCell>
                  <TableCell>{getStatusBadge(session)}</TableCell>
                  <TableCell className="font-medium">{formatHours(session.planned_hours || 0)}</TableCell>
                  <TableCell className="font-medium text-primary">
                    {formatHours(session.net_hours || 0)}
                  </TableCell>
                  <TableCell className="font-medium text-blue-600">
                    {formatHours(calculateProductiveHours(session))}
                  </TableCell>
                  <TableCell>
                    <span className={`font-medium ${getDeltaColor(session.delta_hours || 0)}`}>
                      {getDeltaIcon(session.delta_hours || 0)}{formatHours(Math.abs(session.delta_hours || 0))}
                    </span>
                  </TableCell>
                  <TableCell>
                    {formatMinutesToHours(session.pause_small_total_minutes || 0)}
                  </TableCell>
                  <TableCell>
                    {formatMinutesToHours(session.pause_large_total_minutes || 0)}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
        {showTotals && totals && (
          <TableFooter>
            <TableRow className="bg-muted/50 font-semibold">
              <TableCell colSpan={6}>Gesamt</TableCell>
              <TableCell className="font-bold">{formatHours(totals.plannedHours)}</TableCell>
              <TableCell className="font-bold text-primary">{formatHours(totals.netHours)}</TableCell>
              <TableCell className="font-bold text-blue-600">{formatHours(totals.productiveHours)}</TableCell>
              <TableCell>
                <span className={`font-bold ${getDeltaColor(totals.deltaHours)}`}>
                  {getDeltaIcon(totals.deltaHours)}{formatHours(Math.abs(totals.deltaHours))}
                </span>
              </TableCell>
              <TableCell className="font-bold">{formatMinutesToHours(totals.smallPauses)}</TableCell>
              <TableCell className="font-bold">{formatMinutesToHours(totals.largePauses)}</TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  );
}