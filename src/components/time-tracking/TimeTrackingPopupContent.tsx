import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useWorkSessionSync } from '@/hooks/useWorkSessionSync';
import { 
  Play, 
  Square, 
  Coffee, 
  Utensils
} from 'lucide-react';
import { getBerlinNow } from '@/lib/utils/dateUtils';
import { STATUS_LABELS } from '@/lib/constants/statusTypes';
import { cn } from '@/lib/utils';

interface TimeTrackingPopupContentProps {
  onClose?: () => void;
  isStandalone?: boolean;
}

// Shared UI Komponente - keine Hooks hier
interface TimeTrackingUIProps {
  currentSession: any;
  user: { id: string } | null;
  refreshSession: () => void;
  isStandalone?: boolean;
}

function TimeTrackingUI({ currentSession, user, refreshSession, isStandalone }: TimeTrackingUIProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [modeDuration, setModeDuration] = useState('00:00:00');

  // Live-Uhrzeit Update jede Sekunde
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Modus-Timer Berechnung
  useEffect(() => {
    if (!currentSession) {
      setModeDuration('00:00:00');
      return;
    }

    const calculateDuration = () => {
      const now = new Date();
      let startTime: Date | null = null;

      if (currentSession.status === 'working') {
        if (currentSession.start_time) {
          startTime = new Date(currentSession.start_time);
          let totalPauseMs = 0;

          const smallPauses = Array.isArray(currentSession.small_pauses) ? currentSession.small_pauses : [];
          smallPauses.forEach((pause: any) => {
            if (pause.start) {
              const pauseStart = new Date(pause.start);
              const pauseEnd = pause.end ? new Date(pause.end) : now;
              totalPauseMs += pauseEnd.getTime() - pauseStart.getTime();
            }
          });

          const largePauses = Array.isArray(currentSession.large_pauses) ? currentSession.large_pauses : [];
          largePauses.forEach((pause: any) => {
            if (pause.start) {
              const pauseStart = new Date(pause.start);
              const pauseEnd = pause.end ? new Date(pause.end) : now;
              totalPauseMs += pauseEnd.getTime() - pauseStart.getTime();
            }
          });

          const elapsedMs = now.getTime() - startTime.getTime() - totalPauseMs;
          return formatDuration(Math.max(0, elapsedMs));
        }
      } else if (currentSession.status === 'pause_small' || currentSession.status === 'pause_large') {
        if (currentSession.current_pause_start) {
          startTime = new Date(currentSession.current_pause_start);
          const elapsedMs = now.getTime() - startTime.getTime();
          return formatDuration(elapsedMs);
        }
      }

      return '00:00:00';
    };

    const formatDuration = (ms: number) => {
      const totalSeconds = Math.floor(ms / 1000);
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    };

    setModeDuration(calculateDuration());
    const interval = setInterval(() => {
      setModeDuration(calculateDuration());
    }, 1000);

    return () => clearInterval(interval);
  }, [currentSession]);

  const getProjectId = async () => {
    const { data: userData } = await supabase
      .from('users')
      .select('id')
      .eq('auth_user_id', user?.id)
      .maybeSingle();

    if (userData) {
      const { data: projectData } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', userData.id)
        .limit(1)
        .maybeSingle();

      return projectData?.project_id;
    }
    return null;
  };

  const clockIn = async () => {
    if (!user) return;
    setLoading(true);

    try {
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .maybeSingle();

      if (!userData) throw new Error('User not found');

      const projectId = await getProjectId();
      if (!projectId) throw new Error('Project not found');

      const { data: existingSession } = await supabase
        .from('work_sessions')
        .select('id')
        .eq('agent_id', userData.id)
        .eq('date', new Date().toISOString().split('T')[0])
        .maybeSingle();

      if (existingSession) {
        const { error } = await supabase
          .from('work_sessions')
          .update({
            start_time: getBerlinNow(),
            status: 'working'
          })
          .eq('id', existingSession.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('work_sessions')
          .insert({
            agent_id: userData.id,
            project_id: projectId,
            date: new Date().toISOString().split('T')[0],
            start_time: getBerlinNow(),
            status: 'working',
            pause_small_total_minutes: 0,
            pause_large_total_minutes: 0,
            current_pause_start: null
          });

        if (error) throw error;
      }

      toast({ title: "Erfolgreich eingestempelt" });
      refreshSession();
    } catch (error) {
      console.error('Error clocking in:', error);
      toast({ title: "Fehler", description: "Einstempeln fehlgeschlagen.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const clockOut = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      const { error } = await supabase
        .from('work_sessions')
        .update({
          end_time: getBerlinNow(),
          status: 'logged_out'
        })
        .eq('id', currentSession.id);

      if (error) throw error;

      toast({ title: "Erfolgreich ausgestempelt" });
      refreshSession();
    } catch (error) {
      console.error('Error clocking out:', error);
      toast({ title: "Fehler", description: "Ausstempeln fehlgeschlagen.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const toggleSmallPause = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      const isOnSmallPause = currentSession.status === 'pause_small';
      
      if (isOnSmallPause) {
        const pauseEnd = getBerlinNow();
        const smallPauses = Array.isArray(currentSession.small_pauses) ? currentSession.small_pauses : [];
        const updatedPauses = smallPauses.map((p: any) => 
          p.end === null ? { ...p, end: pauseEnd } : p
        );
        
        const { error } = await supabase
          .from('work_sessions')
          .update({
            small_pauses: updatedPauses,
            current_pause_start: null,
            status: 'working'
          })
          .eq('id', currentSession.id);

        if (error) throw error;
        toast({ title: "Kleine Pause beendet" });
      } else {
        const now = getBerlinNow();
        const smallPauses = Array.isArray(currentSession.small_pauses) ? currentSession.small_pauses : [];
        
        const { error } = await supabase
          .from('work_sessions')
          .update({
            current_pause_start: now,
            status: 'pause_small',
            small_pauses: [...smallPauses, { start: now, end: null }]
          })
          .eq('id', currentSession.id);

        if (error) throw error;
        toast({ title: "Kleine Pause gestartet" });
      }

      await new Promise(resolve => setTimeout(resolve, 100));
      refreshSession();
    } catch (error) {
      console.error('Error toggling small pause:', error);
      toast({ title: "Fehler", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const toggleLargePause = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      const isOnLargePause = currentSession.status === 'pause_large';
      
      if (isOnLargePause) {
        const pauseEnd = getBerlinNow();
        const largePauses = Array.isArray(currentSession.large_pauses) ? currentSession.large_pauses : [];
        const updatedPauses = largePauses.map((p: any) => 
          p.end === null ? { ...p, end: pauseEnd } : p
        );
        
        const { error } = await supabase
          .from('work_sessions')
          .update({
            large_pauses: updatedPauses,
            current_pause_start: null,
            status: 'working'
          })
          .eq('id', currentSession.id);

        if (error) throw error;
        toast({ title: "Grosse Pause beendet" });
      } else {
        const now = getBerlinNow();
        const largePauses = Array.isArray(currentSession.large_pauses) ? currentSession.large_pauses : [];
        
        const { error } = await supabase
          .from('work_sessions')
          .update({
            current_pause_start: now,
            status: 'pause_large',
            large_pauses: [...largePauses, { start: now, end: null }]
          })
          .eq('id', currentSession.id);

        if (error) throw error;
        toast({ title: "Grosse Pause gestartet" });
      }

      await new Promise(resolve => setTimeout(resolve, 100));
      refreshSession();
    } catch (error) {
      console.error('Error toggling large pause:', error);
      toast({ title: "Fehler", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const canClockIn = !currentSession || currentSession.status === 'logged_out';
  const canClockOut = currentSession && currentSession.status === 'working' && currentSession.start_time;
  const canPause = currentSession && currentSession.status === 'working';
  const isOnSmallPause = currentSession?.status === 'pause_small';
  const isOnLargePause = currentSession?.status === 'pause_large';

  const getStatusLabel = () => {
    if (!currentSession) return 'Nicht eingestempelt';
    return STATUS_LABELS[currentSession.status] || currentSession.status;
  };

  const getStatusDotColor = () => {
    if (!currentSession) return 'bg-muted-foreground';
    switch (currentSession.status) {
      case 'working': return 'bg-emerald-500';
      case 'pause_small': return 'bg-amber-500';
      case 'pause_large': return 'bg-orange-500';
      default: return 'bg-muted-foreground';
    }
  };

  return (
    <div className={cn("space-y-4", isStandalone && "p-4")}>
      {/* Live-Uhrzeit */}
      <div className="text-center">
        <p className="text-4xl font-semibold tabular-nums tracking-tight text-foreground">
          {currentTime.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </p>
        <p className="text-xs text-muted-foreground mt-1">Aktuelle Uhrzeit</p>
      </div>

      {/* Status & Dauer */}
      <div className="p-3 rounded-lg bg-muted/50 border border-border/50 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={cn(
              "h-2 w-2 rounded-full animate-pulse",
              getStatusDotColor()
            )} />
            <span className="text-sm text-muted-foreground">Status:</span>
          </div>
          <Badge 
            variant="secondary" 
            className={cn(
              "text-xs",
              currentSession?.status === 'working' && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
              currentSession?.status === 'pause_small' && "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
              currentSession?.status === 'pause_large' && "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20"
            )}
          >
            {getStatusLabel()}
          </Badge>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Dauer:</span>
          <span className="text-lg font-semibold tabular-nums">{modeDuration}</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={clockIn}
          disabled={!canClockIn || loading}
          variant={canClockIn ? "default" : "outline"}
          size="sm"
          className="flex items-center gap-1.5 text-xs"
        >
          <Play className="h-3 w-3" />
          Einstempeln
        </Button>

        <Button
          onClick={clockOut}
          disabled={!canClockOut || loading}
          variant={canClockOut ? "destructive" : "outline"}
          size="sm"
          className="flex items-center gap-1.5 text-xs"
        >
          <Square className="h-3 w-3" />
          Ausstempeln
        </Button>

        <Button
          onClick={toggleSmallPause}
          disabled={(!canPause && !isOnSmallPause) || loading}
          variant={isOnSmallPause ? "secondary" : "outline"}
          size="sm"
          className="flex items-center gap-1.5 text-xs"
        >
          <Coffee className="h-3 w-3" />
          {isOnSmallPause ? 'Beenden' : 'Kleine Pause'}
        </Button>

        <Button
          onClick={toggleLargePause}
          disabled={(!canPause && !isOnLargePause) || loading}
          variant={isOnLargePause ? "secondary" : "outline"}
          size="sm"
          className="flex items-center gap-1.5 text-xs"
        >
          <Utensils className="h-3 w-3" />
          {isOnLargePause ? 'Beenden' : 'Grosse Pause'}
        </Button>
      </div>
    </div>
  );
}

// Standalone Version fuer Pop-up - mit eigener Auth/Session Logik
function StandaloneTimeTracking() {
  const [user, setUser] = useState<{ id: string } | null>(null);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Session und User laden
  useEffect(() => {
    let isMounted = true;
    
    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!isMounted) return;
        
        if (session?.user) {
          setUser({ id: session.user.id });
          
          const { data: userData } = await supabase
            .from('users')
            .select('id')
            .eq('auth_user_id', session.user.id)
            .maybeSingle();
          
          if (isMounted && userData) {
            setAgentId(userData.id);
          }
        }
      } catch (error) {
        console.error('Init error:', error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };
    
    init();
    return () => { isMounted = false; };
  }, []);

  // Work Session laden
  const refreshSession = async () => {
    if (!agentId) return;
    
    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('work_sessions')
      .select('*')
      .eq('agent_id', agentId)
      .eq('date', today)
      .maybeSingle();
    
    setCurrentSession(data);
  };

  useEffect(() => {
    if (agentId) {
      refreshSession();
      
      // Realtime Subscription
      const channel = supabase
        .channel('popup-session-' + agentId)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'work_sessions',
          filter: `agent_id=eq.${agentId}`
        }, () => {
          refreshSession();
        })
        .subscribe();
      
      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [agentId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="h-6 w-6 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="p-4 text-center text-muted-foreground text-sm">
        Nicht angemeldet
      </div>
    );
  }

  return (
    <TimeTrackingUI 
      currentSession={currentSession}
      user={user}
      refreshSession={refreshSession}
      isStandalone={true}
    />
  );
}

// Normale Version mit AuthProvider Hooks
function NormalTimeTracking({ onClose }: { onClose?: () => void }) {
  const { user } = useAuth();
  const { currentSession, refreshSession } = useWorkSessionSync();

  return (
    <TimeTrackingUI 
      currentSession={currentSession}
      user={user}
      refreshSession={refreshSession}
      isStandalone={false}
    />
  );
}

// Export der Hauptkomponente
export default function TimeTrackingPopupContent({ onClose, isStandalone = false }: TimeTrackingPopupContentProps) {
  if (isStandalone) {
    return <StandaloneTimeTracking />;
  }
  
  return <NormalTimeTracking onClose={onClose} />;
}