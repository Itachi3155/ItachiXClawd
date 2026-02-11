import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { Clock, PlayCircle, PauseCircle } from 'lucide-react';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { PauseHistoryCard } from '@/components/time-tracking/PauseHistoryCard';
import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface PauseEntry {
  type: 'klein' | 'gross';
  start: string;
  end?: string;
}

interface AgentWorkDetails {
  agent_id: string;
  agent_name: string;
  date: string;
  start_time?: string;
  end_time?: string;
  status: string;
  net_hours: number;
  gross_hours: number;
  current_pause_start?: string;
  small_pauses?: any[];
  large_pauses?: any[];
}

interface AgentWorkDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  details: AgentWorkDetails | null;
}

export function AgentWorkDetailModal({ isOpen, onClose, details }: AgentWorkDetailModalProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pauseSmallMinutes, setPauseSmallMinutes] = useState(0);
  const [pauseLargeMinutes, setPauseLargeMinutes] = useState(0);

  useEffect(() => {
    if (!details || !isOpen) {
      setSessionId(null);
      return;
    }

    const fetchSessionId = async () => {
      const { data } = await supabase
        .from('work_sessions')
        .select('id, pause_small_total_minutes, pause_large_total_minutes')
        .eq('agent_id', details.agent_id)
        .eq('date', details.date)
        .maybeSingle();

      if (data) {
        setSessionId(data.id);
        setPauseSmallMinutes(data.pause_small_total_minutes || 0);
        setPauseLargeMinutes(data.pause_large_total_minutes || 0);
      }
    };

    fetchSessionId();

    // Real-time subscription for live pause updates
    const channel = supabase
      .channel('agent-detail-updates')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'work_sessions',
          filter: `agent_id=eq.${details.agent_id}`
        },
        (payload: any) => {
          if (payload.new) {
            setPauseSmallMinutes(payload.new.pause_small_total_minutes || 0);
            setPauseLargeMinutes(payload.new.pause_large_total_minutes || 0);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [details, isOpen]);

  if (!details) return null;

  const formatTime = (timestamp?: string) => {
    if (!timestamp) return '-';
    return format(new Date(timestamp), 'HH:mm:ss', { locale: de });
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  // Calculate productive time (net_hours in minutes)
  const productiveMinutes = details.net_hours * 60;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Arbeitsdetails: {details.agent_name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Start & End Time */}
          <Card>
            <CardContent className="pt-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <PlayCircle className="h-4 w-4" />
                    Eingestempelt
                  </div>
                  <div className="text-2xl font-bold tabular-nums">
                    {formatTime(details.start_time)}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <Clock className="h-4 w-4" />
                    Ausgestempelt
                  </div>
                  <div className="text-2xl font-bold tabular-nums">
                    {formatTime(details.end_time)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Daily Summary with Live Updates */}
          <Card>
            <CardContent className="pt-6">
              <h3 className="font-semibold mb-3">Tagesangaben</h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <div className="text-sm text-muted-foreground mb-1">Produktiv</div>
                  <div className="text-xl font-bold text-green-600 tabular-nums">
                    {formatDuration(productiveMinutes)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground mb-1">Pause klein</div>
                  <div className="text-xl font-bold text-yellow-600 tabular-nums">
                    {formatDuration(pauseSmallMinutes)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground mb-1">Pause groß</div>
                  <div className="text-xl font-bold text-orange-600 tabular-nums">
                    {formatDuration(pauseLargeMinutes)}
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Gesamtzeit (Brutto)</span>
                  <span className="text-lg font-bold tabular-nums">
                    {formatDuration(details.gross_hours * 60)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Pause History Card */}
          {sessionId && (
            <PauseHistoryCard 
              sessionId={sessionId}
              agentId={details.agent_id}
              showTitle={true}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
