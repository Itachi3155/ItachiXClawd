import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useWorkSessionSync } from '@/hooks/useWorkSessionSync';
import { Clock, Play, Pause, Square, Coffee, Utensils } from 'lucide-react';
import { WorkSession } from '@/types';
import { getBerlinNow } from '@/lib/utils/dateUtils';

export default function TimeTrackingButtons() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { currentSession, refreshSession } = useWorkSessionSync();
  const [loading, setLoading] = useState(false);

  // Auto-logout check for stale sessions from previous days
  useEffect(() => {
    const checkAndAutoLogout = async () => {
      if (!user || !currentSession) return;
      
      const sessionDate = new Date(currentSession.date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      sessionDate.setHours(0, 0, 0, 0);
      
      if (sessionDate < today && currentSession.status !== 'logged_out') {
        try {
          const { data, error } = await supabase.rpc('auto_logout_stale_sessions');
          
          if (error) throw error;
          
          if (data && data > 0) {
            toast({
              title: "Automatisch ausgestempelt",
              description: `${data} vergessene Session(s) wurden automatisch um 20:00 Uhr beendet.`,
              variant: "default"
            });
            
            refreshSession();
          }
        } catch (error) {
          console.error('Auto-logout failed:', error);
        }
      }
    };
    
    checkAndAutoLogout();
  }, [user, currentSession, refreshSession, toast]);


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

      // Check if session already exists for today
      const { data: existingSession } = await supabase
        .from('work_sessions')
        .select('id')
        .eq('agent_id', userData.id)
        .eq('date', new Date().toISOString().split('T')[0])
        .maybeSingle();

      if (existingSession) {
        // Update existing session
        const { error } = await supabase
          .from('work_sessions')
          .update({
            start_time: getBerlinNow(),
            status: 'working'
          })
          .eq('id', existingSession.id);

        if (error) throw error;
      } else {
        // Insert new session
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

      toast({
        title: "Erfolgreich eingestempelt",
        description: "Ihre Arbeitszeit wurde gestartet."
      });

      refreshSession();
    } catch (error) {
      console.error('Error clocking in:', error);
      toast({
        title: "Fehler",
        description: "Einstempeln fehlgeschlagen.",
        variant: "destructive"
      });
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

      toast({
        title: "Erfolgreich ausgestempelt",
        description: "Ihre Arbeitszeit wurde beendet."
      });

      refreshSession();
    } catch (error) {
      console.error('Error clocking out:', error);
      toast({
        title: "Fehler",
        description: "Ausstempeln fehlgeschlagen.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleSmallPause = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      const isOnSmallPause = (currentSession.status as string) === 'pause_small';
      
      if (isOnSmallPause) {
        // End small pause - update the active pause (with end: null)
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

        toast({
          title: "Kleine Pause beendet"
        });
      } else {
        // Start small pause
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

        toast({
          title: "Kleine Pause gestartet",
          description: "30 Min. bezahlte Pause"
        });
      }

      // Minimal delay to ensure DB update, then refresh
      await new Promise(resolve => setTimeout(resolve, 100));
      refreshSession();
    } catch (error) {
      console.error('Error toggling small pause:', error);
      toast({
        title: "Fehler",
        description: "Pause konnte nicht umgeschaltet werden.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleLargePause = async () => {
    if (!currentSession) return;
    setLoading(true);

    try {
      const isOnLargePause = (currentSession.status as string) === 'pause_large';
      
      if (isOnLargePause) {
        // End large pause - update the active pause (with end: null)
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

        toast({
          title: "Große Pause beendet"
        });
      } else {
        // Start large pause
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

        toast({
          title: "Große Pause gestartet",
          description: "30 Min. unbezahlte Pause"
        });
      }

      // Minimal delay to ensure DB update, then refresh
      await new Promise(resolve => setTimeout(resolve, 100));
      refreshSession();
    } catch (error) {
      console.error('Error toggling large pause:', error);
      toast({
        title: "Fehler",
        description: "Pause konnte nicht umgeschaltet werden.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const canClockIn = !currentSession || currentSession.status === 'logged_out';
  const canClockOut = currentSession && currentSession.status === 'working' && currentSession.start_time;
  const canPause = currentSession && (currentSession.status as string) === 'working';
  const isOnSmallPause = currentSession?.status === 'pause_small';
  const isOnLargePause = currentSession?.status === 'pause_large';

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'working': return 'text-green-600';
      case 'pause_small': return 'text-yellow-600';
      case 'pause_large': return 'text-orange-600';
      default: return 'text-gray-600';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'working': return 'Eingestempelt';
      case 'pause_small': return 'Kleine Pause';
      case 'pause_large': return 'Große Pause';
      case 'logged_out': return 'Ausgestempelt';
      default: return 'Unbekannt';
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Zeiterfassung
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {currentSession && (
          <div className="p-3 bg-muted rounded-lg">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Status:</span>
              <span className={`text-sm font-semibold ${getStatusColor(currentSession.status)}`}>
                {getStatusText(currentSession.status)}
              </span>
            </div>
            {currentSession.start_time && (
              <div className="flex items-center justify-between mt-2">
                <span className="text-sm text-muted-foreground">Beginn:</span>
                <span className="text-sm">
                  {new Date(currentSession.start_time).toLocaleTimeString('de-DE', { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button
            onClick={clockIn}
            disabled={!canClockIn || loading}
            variant={canClockIn ? "default" : "outline"}
            className="flex items-center gap-2"
          >
            <Play className="h-4 w-4" />
            Einstempeln
          </Button>

          <Button
            onClick={clockOut}
            disabled={!canClockOut || loading}
            variant={canClockOut ? "destructive" : "outline"}
            className="flex items-center gap-2"
          >
            <Square className="h-4 w-4" />
            Ausstempeln
          </Button>

          <Button
            onClick={toggleSmallPause}
            disabled={(!canPause && !isOnSmallPause) || loading}
            variant={isOnSmallPause ? "secondary" : "outline"}
            className="flex items-center gap-2"
          >
            <Coffee className="h-4 w-4" />
            {isOnSmallPause ? 'Pause beenden' : 'Kleine Pause'}
          </Button>

          <Button
            onClick={toggleLargePause}
            disabled={(!canPause && !isOnLargePause) || loading}
            variant={isOnLargePause ? "secondary" : "outline"}
            className="flex items-center gap-2"
          >
            <Utensils className="h-4 w-4" />
            {isOnLargePause ? 'Pause beenden' : 'Große Pause'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}