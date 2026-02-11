import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { toast } from 'sonner';
import { Users, Clock, ExternalLink } from 'lucide-react';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';

interface HourDetailModalProps {
  hour: string;
  projectId: string;
  date: Date;
  onClose: () => void;
}

interface AgentShift {
  agent_id: string;
  agent_name: string;
  shift_start: string;
  shift_end: string;
  shift_type: string;
}

export function HourDetailModal({ hour, projectId, date, onClose }: HourDetailModalProps) {
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<AgentShift[]>([]);

  useEffect(() => {
    fetchAgentsForHour();
  }, [hour, projectId, date]);

  const fetchAgentsForHour = async () => {
    try {
      setLoading(true);
      const dateStr = format(date, 'yyyy-MM-dd');
      const dayOfWeek = date.getDay() === 0 ? 7 : date.getDay();
      
      // hour is now "08:30" format
      const hourTime = hour;

      // 1. Get all agents in project
      const { data: projectAgents, error: projectError } = await supabase
        .from('project_agents')
        .select('agent_id')
        .eq('project_id', projectId);

      if (projectError) throw projectError;

      if (!projectAgents || projectAgents.length === 0) {
        setAgents([]);
        return;
      }

      const agentIds = projectAgents.map(pa => pa.agent_id);

      // 2. Calculate week start (Monday)
      const weekStart = format(
        new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay() + 1),
        'yyyy-MM-dd'
      );

      // 3. Fetch weekly schedules
      const { data: schedules, error: schedulesError } = await supabase
        .from('weekly_schedules')
        .select('*')
        .in('agent_id', agentIds)
        .eq('week_start', weekStart)
        .contains('work_days', [dayOfWeek]);

      if (schedulesError) throw schedulesError;

      // 4. Fetch shift overrides for this specific date
      const { data: overrides, error: overridesError } = await supabase
        .from('shift_overrides')
        .select('*')
        .in('agent_id', agentIds)
        .eq('date', dateStr);

      if (overridesError) throw overridesError;

      // 5. Fetch sick days
      const { data: sickDays, error: sickError } = await supabase
        .from('sick_days')
        .select('agent_id')
        .in('agent_id', agentIds)
        .eq('date', dateStr);

      if (sickError) throw sickError;

      const sickAgentIds = sickDays?.map(sd => sd.agent_id) || [];

      // 6. Filter agents working at this hour
      const workingAgents = schedules?.filter(schedule => {
        // Skip sick agents
        if (sickAgentIds.includes(schedule.agent_id)) return false;

        // Skip if day off
        if (schedule.day_off === dayOfWeek) return false;

        // Check for override
        const override = overrides?.find(o => o.agent_id === schedule.agent_id);
        const shiftStart = override?.shift_start || schedule.shift_start;
        const shiftEnd = override?.shift_end || schedule.shift_end;
        const shiftType = override?.shift_type || schedule.shift_type;

        // Exclude non-working shift types
        if (['Frei', 'Krank', 'Urlaub'].includes(shiftType)) return false;
        if (!shiftStart || !shiftEnd) return false;

        // Check if hour falls within shift time
        return hourTime >= shiftStart && hourTime <= shiftEnd;
      }) || [];

      // 7. Fetch agent names
      const { data: users, error: usersError } = await supabase
        .from('users')
        .select('id, name')
        .in('id', workingAgents.map(s => s.agent_id));

      if (usersError) throw usersError;

      // 8. Map agents with names
      const agentsWithNames = workingAgents.map(schedule => {
        const override = overrides?.find(o => o.agent_id === schedule.agent_id);
        return {
          agent_id: schedule.agent_id,
          agent_name: users?.find(u => u.id === schedule.agent_id)?.name || 'Unbekannt',
          shift_start: (override?.shift_start || schedule.shift_start) || '',
          shift_end: (override?.shift_end || schedule.shift_end) || '',
          shift_type: override?.shift_type || schedule.shift_type
        };
      });

      setAgents(agentsWithNames);
    } catch (error) {
      console.error('Error fetching agents for hour:', error);
      toast.error('Fehler beim Laden der Agenten');
      setAgents([]);
    } finally {
      setLoading(false);
    }
  };

  const getShiftTypeBadgeVariant = (shiftType: string) => {
    switch (shiftType) {
      case 'FS': return 'default';
      case 'SS': return 'secondary';
      case 'MS': return 'outline';
      default: return 'outline';
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            Details für {hour} Uhr
          </DialogTitle>
          <DialogDescription>
            {format(date, 'EEEE, dd. MMMM yyyy', { locale: de })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <LoadingSpinner />
            </div>
          ) : agents.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Users className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>Keine Agenten in dieser Stunde eingeplant</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  {agents.length} {agents.length === 1 ? 'Agent' : 'Agenten'} arbeiten
                </h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    // Navigate to shift planning page
                    window.location.href = `/wmf/project/${projectId}/shift-planning`;
                  }}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Schichtplan bearbeiten
                </Button>
              </div>

              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {agents.map((agent) => (
                  <div 
                    key={agent.agent_id}
                    className="flex items-center justify-between p-3 rounded-lg border border-border bg-card hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Users className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{agent.agent_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {agent.shift_start} - {agent.shift_end}
                        </p>
                      </div>
                    </div>
                    <Badge variant={getShiftTypeBadgeVariant(agent.shift_type)}>
                      {agent.shift_type}
                    </Badge>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
