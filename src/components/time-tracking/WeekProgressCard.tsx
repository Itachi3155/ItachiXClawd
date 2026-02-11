import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWeeklyPlan } from '@/hooks/useWeeklyPlan';
import { useWorkSessions } from '@/hooks/useWorkSessions';
import { format, startOfWeek, endOfWeek } from 'date-fns';
import { de } from 'date-fns/locale';
import { TrendingUp } from 'lucide-react';
import { WorkSession } from '@/types';

export function WeekProgressCard() {
  const { sessions } = useWorkSessions();
  const { plannedDays, loading: planLoading } = useWeeklyPlan();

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
        return {
          ...existingSession,
          planned_hours: plannedDay.planned_hours,
        };
      } else {
        return {
          id: `planned-${plannedDay.date}`,
          date: plannedDay.date,
          agent_id: '',
          project_id: '',
          status: 'logged_out',
          start_time: null,
          end_time: null,
          planned_hours: plannedDay.planned_hours,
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
        } as WorkSession;
      }
    }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  };

  const combinedWeeklySessions = getCombinedWeeklySessions();

  // Berechne gesamte geplante Stunden
  const totalPlannedHours = combinedWeeklySessions.reduce((sum, session) => {
    return sum + (session.planned_hours || 0);
  }, 0);

  // Berechne tatsächlich gearbeitete Stunden
  const totalWorkedHours = combinedWeeklySessions.reduce((sum, session) => {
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

  if (planLoading) {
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5" />
          Wochenfortschritt
        </CardTitle>
      </CardHeader>
      <CardContent>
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
            {combinedWeeklySessions.map((session) => {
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
      </CardContent>
    </Card>
  );
}
