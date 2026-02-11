import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useWorkSessionSync } from '@/hooks/useWorkSessionSync';
import { 
  Clock, 
  Play, 
  Square, 
  Coffee, 
  Utensils, 
  X, 
  Minus,
  Maximize2,
  GripVertical
} from 'lucide-react';
import { getBerlinNow } from '@/lib/utils/dateUtils';
import { STATUS_LABELS } from '@/lib/constants/statusTypes';
import { cn } from '@/lib/utils';

interface TimeTrackingPopupProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function TimeTrackingPopup({ isOpen, onClose }: TimeTrackingPopupProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { currentSession, refreshSession } = useWorkSessionSync();
  const [loading, setLoading] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [modeDuration, setModeDuration] = useState('00:00:00');
  const [position, setPosition] = useState({ x: 20, y: 20 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);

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
        // Bei working: Zeit seit start_time minus alle Pausen
        if (currentSession.start_time) {
          startTime = new Date(currentSession.start_time);
          let totalPauseMs = 0;

          // Kleine Pausen berechnen
          const smallPauses = Array.isArray(currentSession.small_pauses) ? currentSession.small_pauses : [];
          smallPauses.forEach((pause: any) => {
            if (pause.start) {
              const pauseStart = new Date(pause.start);
              const pauseEnd = pause.end ? new Date(pause.end) : now;
              totalPauseMs += pauseEnd.getTime() - pauseStart.getTime();
            }
          });

          // Grosse Pausen berechnen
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
        // Bei Pause: Zeit seit current_pause_start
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

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Dragging
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position.x,
      initialY: position.y
    };
  }, [position]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !dragRef.current) return;
      const deltaX = e.clientX - dragRef.current.startX;
      const deltaY = e.clientY - dragRef.current.startY;
      setPosition({
        x: Math.max(0, Math.min(window.innerWidth - 300, dragRef.current.initialX + deltaX)),
        y: Math.max(0, Math.min(window.innerHeight - 100, dragRef.current.initialY + deltaY))
      });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      dragRef.current = null;
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const getProjectId = async () => {
    const { data: userData } = await supabase
      .from('users')
      .select('id')
      .eq('auth_user_id', user?.id)
      .single();

    if (userData) {
      const { data: projectData } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', userData.id)
        .limit(1)
        .single();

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
        .single();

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

  const getStatusColor = () => {
    if (!currentSession) return 'bg-muted';
    switch (currentSession.status) {
      case 'working': return 'bg-green-500';
      case 'pause_small': return 'bg-yellow-500';
      case 'pause_large': return 'bg-orange-500';
      default: return 'bg-muted';
    }
  };

  const getStatusLabel = () => {
    if (!currentSession) return 'Nicht eingestempelt';
    return STATUS_LABELS[currentSession.status] || currentSession.status;
  };

  if (!isOpen) return null;

  // Minimierter Modus
  if (isMinimized) {
    return (
      <div
        className="fixed z-[9999] cursor-move select-none"
        style={{ left: position.x, top: position.y }}
        onMouseDown={handleMouseDown}
      >
        <Button
          variant="outline"
          size="icon"
          className={cn(
            "h-12 w-12 rounded-full shadow-lg border-2",
            getStatusColor(),
            "hover:scale-110 transition-transform"
          )}
          onClick={() => setIsMinimized(false)}
        >
          <Clock className="h-5 w-5 text-white" />
        </Button>
      </div>
    );
  }

  // Erweiterter Modus
  return (
    <div
      className="fixed z-[9999] select-none"
      style={{ left: position.x, top: position.y }}
      role="dialog"
      aria-label="Zeiterfassung Pop-up"
    >
      <Card className="w-80 shadow-2xl border-2 border-primary/20 bg-background/95 backdrop-blur-sm">
        {/* Header mit Drag-Handle */}
        <div 
          className="flex items-center justify-between p-3 border-b border-border/50 cursor-move bg-muted/30"
          onMouseDown={handleMouseDown}
        >
          <div className="flex items-center gap-2">
            <GripVertical className="h-4 w-4 text-muted-foreground" />
            <span className="font-semibold text-sm">Zeiterfassung</span>
          </div>
          <div className="flex items-center gap-1">
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-7 w-7"
              onClick={() => setIsMinimized(true)}
            >
              <Minus className="h-3 w-3" />
            </Button>
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-7 w-7"
              onClick={onClose}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Live-Uhrzeit */}
          <div className="text-center">
            <p className="text-4xl font-bold font-mono tracking-wider text-foreground">
              {currentTime.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Aktuelle Uhrzeit</p>
          </div>

          {/* Status & Dauer */}
          <div className="p-3 rounded-lg bg-muted/50 border border-border/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Status:</span>
              <Badge 
                variant="secondary" 
                className={cn(
                  "text-xs",
                  currentSession?.status === 'working' && "bg-green-500/10 text-green-600 border-green-500/20",
                  currentSession?.status === 'pause_small' && "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
                  currentSession?.status === 'pause_large' && "bg-orange-500/10 text-orange-600 border-orange-500/20"
                )}
              >
                {getStatusLabel()}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Dauer:</span>
              <span className="font-mono text-lg font-semibold">{modeDuration}</span>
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
      </Card>
    </div>
  );
}
