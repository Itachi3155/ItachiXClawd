import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useWorkSessions } from '@/hooks/useWorkSessions';
import { 
  Clock, 
  Play, 
  Pause, 
  Square, 
  Coffee, 
  Utensils 
} from 'lucide-react';
import { formatDisplayDateTime, formatTime } from '@/lib/utils/dateUtils';
import { getSessionStatusDisplay } from '@/lib/utils/workTimeUtils';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { WORK_SESSION_STATUS } from '@/lib/constants';

export function TimeTrackingCard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { currentSession, loading, createSession, updateSession, finishSession } = useWorkSessions();
  const [actionLoading, setActionLoading] = useState(false);

  const handleTimeTracking = async (action: string) => {
    if (!user || !currentSession?.id) return;

    setActionLoading(true);
    try {
      const now = new Date().toISOString();

      switch (action) {
        case 'start':
          await createSession('default-project-id');
          toast({
            title: 'Eingestempelt',
            description: 'Arbeitszeit wurde gestartet.',
          });
          break;

        case 'small_pause':
          if (currentSession.status === WORK_SESSION_STATUS.WORKING) {
            // Start small pause
            await updateSession(currentSession.id, {
              current_pause_start: now,
              status: WORK_SESSION_STATUS.SMALL_PAUSE,
            });
            toast({
              title: 'Kleine Pause gestartet',
              description: 'Maximale Dauer: 30 Minuten (wird bezahlt)',
            });
          } else if (currentSession.status === WORK_SESSION_STATUS.SMALL_PAUSE) {
            // End small pause - add to pauses array
            const pauseStart = currentSession.current_pause_start;
            if (!pauseStart) return;
            
            const durationMs = new Date(now).getTime() - new Date(pauseStart).getTime();
            const durationMinutes = Math.min(30, Math.round(durationMs / 60000));
            
            const smallPauses = Array.isArray(currentSession.small_pauses) 
              ? currentSession.small_pauses 
              : [];
            
            const newPause = {
              start: pauseStart,
              end: now
            };
            
            await updateSession(currentSession.id, {
              small_pauses: [...smallPauses, newPause],
              current_pause_start: null,
              status: WORK_SESSION_STATUS.WORKING,
            });
            
            toast({
              title: 'Kleine Pause beendet',
              description: `Pause: ${durationMinutes} Minuten`,
            });
          }
          break;

        case 'large_pause':
          if (currentSession.status === WORK_SESSION_STATUS.WORKING) {
            // Start large pause
            await updateSession(currentSession.id, {
              current_pause_start: now,
              status: WORK_SESSION_STATUS.LARGE_PAUSE,
            });
            toast({
              title: 'Große Pause gestartet',
              description: 'Feste Dauer: 30 Minuten (unbezahlt)',
            });
          } else if (currentSession.status === WORK_SESSION_STATUS.LARGE_PAUSE) {
            // End large pause - add to pauses array
            const pauseStart = currentSession.current_pause_start;
            if (!pauseStart) return;
            
            const largePauses = Array.isArray(currentSession.large_pauses) 
              ? currentSession.large_pauses 
              : [];
            
            const newPause = {
              start: pauseStart,
              end: now
            };
            
            await updateSession(currentSession.id, {
              large_pauses: [...largePauses, newPause],
              current_pause_start: null,
              status: WORK_SESSION_STATUS.WORKING,
            });
            
            toast({
              title: 'Große Pause beendet',
              description: 'Pause: 30 Minuten (unbezahlt)',
            });
          }
          break;

        case 'finish':
          await finishSession(currentSession.id);
          toast({
            title: 'Ausgestempelt',
            description: 'Arbeitszeit wurde beendet.',
          });
          break;
      }
    } catch (error) {
      console.error('Error updating session:', error);
      toast({
        title: 'Fehler',
        description: 'Aktion konnte nicht ausgeführt werden.',
        variant: 'destructive',
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <LoadingSpinner text="Lade Arbeitszeit..." />
        </CardContent>
      </Card>
    );
  }

  const statusDisplay = currentSession ? getSessionStatusDisplay(currentSession.status) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Zeiterfassung
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Current Status */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Status:</span>
          {statusDisplay ? (
            <Badge variant={statusDisplay.variant}>{statusDisplay.text}</Badge>
          ) : (
            <Badge variant="outline">Nicht eingestempelt</Badge>
          )}
        </div>

        {/* Session Information */}
        {currentSession && (
          <div className="space-y-2 text-sm">
            {currentSession.start_time && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Gestartet:</span>
                <span>{formatTime(currentSession.start_time)}</span>
              </div>
            )}
            
            {currentSession.status === 'pause_small' && currentSession.current_pause_start && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Kleine Pause seit:</span>
                <span>{formatTime(currentSession.current_pause_start)}</span>
              </div>
            )}
            
            {currentSession.status === 'pause_large' && currentSession.current_pause_start && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Große Pause seit:</span>
                <span>{formatTime(currentSession.current_pause_start)}</span>
              </div>
            )}
          </div>
        )}

        {/* Control Buttons */}
        <div className="grid grid-cols-2 gap-2">
          {!currentSession ? (
            <Button
              onClick={() => handleTimeTracking('start')}
              disabled={actionLoading}
              className="col-span-2"
            >
              <Play className="h-4 w-4 mr-2" />
              Einstempeln
            </Button>
          ) : (
            <>
              <Button
                variant={currentSession.status === WORK_SESSION_STATUS.SMALL_PAUSE ? 'default' : 'secondary'}
                onClick={() => handleTimeTracking('small_pause')}
                disabled={actionLoading}
                size="sm"
              >
                <Coffee className="h-4 w-4 mr-2" />
                {currentSession.status === WORK_SESSION_STATUS.SMALL_PAUSE ? 'Pause beenden' : 'Kleine Pause'}
              </Button>
              
              <Button
                variant={currentSession.status === WORK_SESSION_STATUS.LARGE_PAUSE ? 'default' : 'secondary'}
                onClick={() => handleTimeTracking('large_pause')}
                disabled={actionLoading}
                size="sm"
              >
                <Utensils className="h-4 w-4 mr-2" />
                {currentSession.status === WORK_SESSION_STATUS.LARGE_PAUSE ? 'Pause beenden' : 'Große Pause'}
              </Button>
              
              <Button
                variant="destructive"
                onClick={() => handleTimeTracking('finish')}
                disabled={actionLoading}
                className="col-span-2"
              >
                <Square className="h-4 w-4 mr-2" />
                Ausstempeln
              </Button>
            </>
          )}
        </div>

        {actionLoading && (
          <div className="flex justify-center">
            <LoadingSpinner size="sm" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}