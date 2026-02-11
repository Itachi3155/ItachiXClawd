import { useEffect, useState, useCallback } from 'react';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { Clock, AlertCircle, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { getBerlinNow } from '@/lib/utils/dateUtils';
import { STATUS_LABELS } from '@/lib/constants/statusTypes';
import { cn } from '@/lib/utils';
import { Play, Square, Coffee, Utensils } from 'lucide-react';

const queryClient = new QueryClient();

function TimeTrackerContent() {
  const { toast } = useToast();
  const [isReady, setIsReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [agentName, setAgentName] = useState<string>('');
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [currentSession, setCurrentSession] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [modeDuration, setModeDuration] = useState('00:00:00');

  // Live-Uhrzeit Update
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Session laden
  const refreshSession = useCallback(async () => {
    if (!agentId) return;
    
    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('work_sessions')
      .select('*')
      .eq('agent_id', agentId)
      .eq('date', today)
      .maybeSingle();
    
    setCurrentSession(data);
  }, [agentId]);

  // Initial Session Check mit Retry
  useEffect(() => {
    document.title = 'Zeiterfassung - FLINE.Cloud';
    
    let isMounted = true;
    let retryCount = 0;
    const maxRetries = 3;
    
    const checkSession = async () => {
      try {
        // Kurze Verzoegerung um sicherzustellen dass localStorage synchronisiert ist
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('Session error:', error);
        }
        
        if (!isMounted) return;
        
        if (session?.user) {
          setHasSession(true);
          setAuthUserId(session.user.id);
          
          // Agent-Daten laden
          const { data: userData } = await supabase
            .from('users')
            .select('id, name')
            .eq('auth_user_id', session.user.id)
            .maybeSingle();
          
          if (isMounted && userData) {
            setAgentName(userData.name || 'Agent');
            setAgentId(userData.id);
          }
        } else if (retryCount < maxRetries) {
          // Retry falls Session noch nicht verfuegbar
          retryCount++;
          setTimeout(checkSession, 500);
          return;
        }
        
        if (isMounted) {
          setIsReady(true);
        }
      } catch (error) {
        console.error('Session check error:', error);
        if (isMounted) {
          setIsReady(true);
        }
      }
    };
    
    checkSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // Work Session laden wenn agentId verfuegbar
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
  }, [agentId, refreshSession]);

  // Modus-Timer Berechnung
  useEffect(() => {
    if (!currentSession) {
      setModeDuration('00:00:00');
      return;
    }

    const calculateDuration = () => {
      const now = new Date();

      if (currentSession.status === 'working' && currentSession.start_time) {
        const startTime = new Date(currentSession.start_time);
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
      } else if ((currentSession.status === 'pause_small' || currentSession.status === 'pause_large') && currentSession.current_pause_start) {
        const startTime = new Date(currentSession.current_pause_start);
        const elapsedMs = now.getTime() - startTime.getTime();
        return formatDuration(elapsedMs);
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

  // Actions
  const getProjectId = async () => {
    if (!agentId) return null;
    
    const { data: projectData } = await supabase
      .from('project_agents')
      .select('project_id')
      .eq('agent_id', agentId)
      .limit(1)
      .maybeSingle();

    return projectData?.project_id;
  };

  const clockIn = async () => {
    if (!agentId) return;
    setLoading(true);

    try {
      const projectId = await getProjectId();
      if (!projectId) throw new Error('Projekt nicht gefunden');

      const today = new Date().toISOString().split('T')[0];
      const { data: existingSession } = await supabase
        .from('work_sessions')
        .select('id')
        .eq('agent_id', agentId)
        .eq('date', today)
        .maybeSingle();

      if (existingSession) {
        await supabase
          .from('work_sessions')
          .update({ start_time: getBerlinNow(), status: 'working' })
          .eq('id', existingSession.id);
      } else {
        await supabase
          .from('work_sessions')
          .insert({
            agent_id: agentId,
            project_id: projectId,
            date: today,
            start_time: getBerlinNow(),
            status: 'working',
            pause_small_total_minutes: 0,
            pause_large_total_minutes: 0
          });
      }

      toast({ title: "Erfolgreich eingestempelt" });
      refreshSession();
    } catch (error) {
      console.error('Clock in error:', error);
      toast({ title: "Fehler", description: "Einstempeln fehlgeschlagen.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const clockOut = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      await supabase
        .from('work_sessions')
        .update({ end_time: getBerlinNow(), status: 'logged_out' })
        .eq('id', currentSession.id);

      toast({ title: "Erfolgreich ausgestempelt" });
      refreshSession();
    } catch (error) {
      console.error('Clock out error:', error);
      toast({ title: "Fehler", description: "Ausstempeln fehlgeschlagen.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const toggleSmallPause = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      const isOnPause = currentSession.status === 'pause_small';
      
      if (isOnPause) {
        const pauseEnd = getBerlinNow();
        const smallPauses = Array.isArray(currentSession.small_pauses) ? currentSession.small_pauses : [];
        const updatedPauses = smallPauses.map((p: any) => 
          p.end === null ? { ...p, end: pauseEnd } : p
        );
        
        await supabase
          .from('work_sessions')
          .update({ small_pauses: updatedPauses, current_pause_start: null, status: 'working' })
          .eq('id', currentSession.id);

        toast({ title: "Kleine Pause beendet" });
      } else {
        const now = getBerlinNow();
        const smallPauses = Array.isArray(currentSession.small_pauses) ? currentSession.small_pauses : [];
        
        await supabase
          .from('work_sessions')
          .update({
            current_pause_start: now,
            status: 'pause_small',
            small_pauses: [...smallPauses, { start: now, end: null }]
          })
          .eq('id', currentSession.id);

        toast({ title: "Kleine Pause gestartet" });
      }

      refreshSession();
    } catch (error) {
      console.error('Toggle small pause error:', error);
      toast({ title: "Fehler", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const toggleLargePause = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      const isOnPause = currentSession.status === 'pause_large';
      
      if (isOnPause) {
        const pauseEnd = getBerlinNow();
        const largePauses = Array.isArray(currentSession.large_pauses) ? currentSession.large_pauses : [];
        const updatedPauses = largePauses.map((p: any) => 
          p.end === null ? { ...p, end: pauseEnd } : p
        );
        
        await supabase
          .from('work_sessions')
          .update({ large_pauses: updatedPauses, current_pause_start: null, status: 'working' })
          .eq('id', currentSession.id);

        toast({ title: "Große Pause beendet" });
      } else {
        const now = getBerlinNow();
        const largePauses = Array.isArray(currentSession.large_pauses) ? currentSession.large_pauses : [];
        
        await supabase
          .from('work_sessions')
          .update({
            current_pause_start: now,
            status: 'pause_large',
            large_pauses: [...largePauses, { start: now, end: null }]
          })
          .eq('id', currentSession.id);

        toast({ title: "Große Pause gestartet" });
      }

      refreshSession();
    } catch (error) {
      console.error('Toggle large pause error:', error);
      toast({ title: "Fehler", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // UI Helpers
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

  // Loading State
  if (!isReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="relative">
          <div className="h-10 w-10 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
        </div>
      </div>
    );
  }

  // Not Logged In State
  if (!hasSession) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background p-6">
        <div className="h-14 w-14 rounded-2xl bg-destructive/10 flex items-center justify-center mb-4">
          <AlertCircle className="h-7 w-7 text-destructive" />
        </div>
        <p className="text-center text-foreground font-medium mb-1">
          Nicht angemeldet
        </p>
        <p className="text-center text-muted-foreground text-sm mb-4">
          Bitte melde dich zuerst im Hauptfenster an.
        </p>
        <Button 
          variant="outline" 
          size="sm"
          onClick={() => window.location.reload()}
          className="gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          Erneut prüfen
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header mit Gradient */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-primary via-primary/80 to-accent opacity-90" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_-20%,rgba(255,255,255,0.2),transparent_50%)]" />
        
        <div className="relative flex items-center gap-3 px-4 py-3.5">
          <div className="h-9 w-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shadow-lg">
            <Clock className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="font-semibold text-white text-sm">Zeiterfassung</h1>
            <p className="text-white/90 text-xs font-medium">
              {agentName}
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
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
              <div className={cn("h-2 w-2 rounded-full animate-pulse", getStatusDotColor())} />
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
            {isOnLargePause ? 'Beenden' : 'Große Pause'}
          </Button>
        </div>
      </div>
      
      <Toaster />
      <Sonner />
    </div>
  );
}

export default function TimeTrackerPopup() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={queryClient}>
        <TimeTrackerContent />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
