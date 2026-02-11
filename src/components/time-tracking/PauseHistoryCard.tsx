import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, Coffee, Utensils, Calendar as CalendarIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { timeTrackingService, PauseHistoryEntry, formatSeconds, formatTimestamp, calculateLiveDuration } from '@/services/timeTrackingService';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';

interface PauseHistoryCardProps {
  sessionId?: string;
  agentId?: string;
  showTitle?: boolean;
  compact?: boolean;
}

export function PauseHistoryCard({ sessionId, agentId, showTitle = true, compact = false }: PauseHistoryCardProps) {
  const [pauses, setPauses] = useState<PauseHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>();
  const [currentSessionId, setCurrentSessionId] = useState(sessionId);

  useEffect(() => {
    loadPauses();
    
    // Live-Timer für aktive Pausen
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    
    return () => clearInterval(timer);
  }, [currentSessionId]);

  // Realtime-Subscription für Live-Updates
  useEffect(() => {
    if (!currentSessionId) return;

    const channel = supabase
      .channel('pause-history-updates')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'work_sessions',
          filter: `id=eq.${currentSessionId}`
        },
        () => {
          // Warte kurz auf DB-Trigger, dann reload
          setTimeout(() => loadPauses(), 150);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentSessionId]);

  const loadPauses = async () => {
    if (!currentSessionId) return;
    
    try {
      const data = await timeTrackingService.getPauseHistory(currentSessionId);
      setPauses(data);
    } catch (error) {
      console.error('Error loading pause history:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDateSelect = async (date: Date | undefined) => {
    if (!date || !agentId) return;
    
    setSelectedDate(date);
    setLoading(true);
    
    try {
      // Lade Session für das ausgewählte Datum
      const { data: sessions } = await supabase
        .from('work_sessions')
        .select('id')
        .eq('agent_id', agentId)
        .eq('date', format(date, 'yyyy-MM-dd'))
        .order('start_time', { ascending: false })
        .limit(1);
      
      if (sessions && sessions.length > 0) {
        setCurrentSessionId(sessions[0].id);
      } else {
        setPauses([]);
        setLoading(false);
      }
    } catch (error) {
      console.error('Error loading session for date:', error);
      setLoading(false);
    }
  };

  const getLiveDuration = (startTime: string): string => {
    const seconds = calculateLiveDuration(startTime);
    return formatSeconds(seconds);
  };

  const smallPauses = pauses.filter(p => p.pause_type === 'klein');
  const largePauses = pauses.filter(p => p.pause_type === 'gross');

  const totalSmallSeconds = smallPauses.reduce((sum, p) => sum + (p.duration_seconds || 0), 0);
  const totalLargeSeconds = largePauses.reduce((sum, p) => sum + (p.duration_seconds || 0), 0);

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          {showTitle && (
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Pausenhistorie
            </CardTitle>
          )}
          
          {agentId && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "justify-start text-left font-normal",
                    !selectedDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {selectedDate ? format(selectedDate, "dd.MM.yyyy", { locale: de }) : "Tag wählen"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={handleDateSelect}
                  disabled={(date) => date > new Date()}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                  locale={de}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Kleine Pausen */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Coffee className="h-4 w-4 text-yellow-600" />
              <span className="font-semibold text-sm">Kleine Pausen (bezahlt)</span>
            </div>
            <Badge variant="outline" className="text-yellow-600 tabular-nums">
              Summe {formatSeconds(totalSmallSeconds)}
            </Badge>
          </div>
          {smallPauses.length > 0 ? (
            <div className="space-y-2">
              {smallPauses.map((pause, idx) => (
                <div
                  key={idx}
                  className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                    pause.is_active 
                      ? 'bg-yellow-100 dark:bg-yellow-900/40 border-yellow-400 dark:border-yellow-600 animate-pulse' 
                      : 'bg-yellow-50 dark:bg-yellow-950/30 border-yellow-200 dark:border-yellow-800'
                  }`}
                >
                  <div className="flex-1">
                    <div className="font-medium text-sm text-foreground">Pause {pause.pause_number}</div>
                    <div className="text-xs text-muted-foreground mt-1 tabular-nums">
                      <span className="font-semibold">{formatTimestamp(pause.start_time)}</span>
                      {' → '}
                      <span className="font-semibold">
                        {pause.end_time ? formatTimestamp(pause.end_time) : '●●●'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    {pause.is_active ? (
                      <div className="space-y-1">
                        <Badge className="bg-yellow-500 dark:bg-yellow-600 text-white">Läuft</Badge>
                        <div className="tabular-nums text-sm font-bold text-yellow-700 dark:text-yellow-400">
                          {getLiveDuration(pause.start_time)}
                        </div>
                      </div>
                    ) : (
                      <span className="tabular-nums text-sm font-semibold text-foreground">
                        {pause.duration_display}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground text-center py-4 bg-muted/30 rounded-lg">
              Keine kleinen Pausen
            </div>
          )}
        </div>

        {/* Große Pausen */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Utensils className="h-4 w-4 text-orange-600" />
              <span className="font-semibold text-sm">Große Pausen (unbezahlt)</span>
            </div>
            <Badge variant="outline" className="text-orange-600 tabular-nums">
              Summe {formatSeconds(totalLargeSeconds)}
            </Badge>
          </div>
          {largePauses.length > 0 ? (
            <div className="space-y-2">
              {largePauses.map((pause, idx) => (
                <div
                  key={idx}
                  className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                    pause.is_active 
                      ? 'bg-orange-100 dark:bg-orange-900/40 border-orange-400 dark:border-orange-600 animate-pulse' 
                      : 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800'
                  }`}
                >
                  <div className="flex-1">
                    <div className="font-medium text-sm text-foreground">Pause {pause.pause_number}</div>
                    <div className="text-xs text-muted-foreground mt-1 tabular-nums">
                      <span className="font-semibold">{formatTimestamp(pause.start_time)}</span>
                      {' → '}
                      <span className="font-semibold">
                        {pause.end_time ? formatTimestamp(pause.end_time) : '●●●'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    {pause.is_active ? (
                      <div className="space-y-1">
                        <Badge className="bg-orange-500 dark:bg-orange-600 text-white">Läuft</Badge>
                        <div className="tabular-nums text-sm font-bold text-orange-700 dark:text-orange-400">
                          {getLiveDuration(pause.start_time)}
                        </div>
                      </div>
                    ) : (
                      <span className="tabular-nums text-sm font-semibold text-foreground">
                        {pause.duration_display}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground text-center py-4 bg-muted/30 rounded-lg">
              Keine großen Pausen
            </div>
          )}
        </div>

        {/* Zusammenfassung */}
        <div className="pt-4 border-t">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">Gesamt Pausenzeit:</span>
            <span className="tabular-nums font-bold text-lg">
              {formatSeconds(totalSmallSeconds + totalLargeSeconds)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
