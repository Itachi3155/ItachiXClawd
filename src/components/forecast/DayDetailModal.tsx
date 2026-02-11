import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { Clock, Users, AlertCircle } from 'lucide-react';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';

interface AgentSchedule {
  agent_id: string;
  agent_name: string;
  shift_type: string;
  start_time: string;
  end_time: string;
  planned_hours: number;
  is_working: boolean;
}

interface DayDetailModalProps {
  projectId: string;
  date: Date;
  onClose: () => void;
}

import { SHIFT_TIMES, SHIFT_LABELS } from '@/lib/constants/shiftColors';

export function DayDetailModal({ projectId, date, onClose }: DayDetailModalProps) {
  const [schedules, setSchedules] = useState<AgentSchedule[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDayDetails();
  }, [projectId, date]);

  const fetchDayDetails = async () => {
    try {
      setLoading(true);
      const dateStr = format(date, 'yyyy-MM-dd');
      const dayOfWeek = date.getDay();

      // Get all agents for this project
      const { data: projectAgents, error: agentsError } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner (
            id,
            name
          )
        `)
        .eq('project_id', projectId);

      if (agentsError) throw agentsError;

      const agentIds = projectAgents?.map((pa: any) => pa.users?.id).filter(Boolean) || [];

      // Get weekly schedules for these agents covering this date
      const { data: weeklySchedules, error: schedulesError } = await supabase
        .from('weekly_schedules')
        .select('agent_id, shift_type, shift_start, shift_end, day_off')
        .in('agent_id', agentIds)
        .lte('week_start', dateStr)
        .gte('week_start', format(new Date(date.getTime() - 7 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'));

      if (schedulesError) throw schedulesError;

      // Build schedule list
      const agentSchedules: AgentSchedule[] = [];

      for (const pa of projectAgents || []) {
        const agentId = pa.users?.id;
        const agentName = pa.users?.name || 'Unbekannt';

        // Find schedule for this agent
        const schedule = weeklySchedules?.find((ws: any) => ws.agent_id === agentId);

        if (!schedule) {
          agentSchedules.push({
            agent_id: agentId,
            agent_name: agentName,
            shift_type: 'nicht_geplant',
            start_time: '-',
            end_time: '-',
            planned_hours: 0,
            is_working: false
          });
          continue;
        }

        // Check if this is the agent's day off
        const isDayOff = schedule.day_off === dayOfWeek;

        if (isDayOff) {
          agentSchedules.push({
            agent_id: agentId,
            agent_name: agentName,
            shift_type: 'frei',
            start_time: '-',
            end_time: '-',
            planned_hours: 0,
            is_working: false
          });
          continue;
        }

        // Get shift times
        const shiftType = schedule.shift_type as keyof typeof SHIFT_TIMES;
        const shiftInfo = SHIFT_TIMES[shiftType] || { start: '08:00', end: '16:00', hours: 8 };

        const startTime = schedule.shift_start || shiftInfo.start;
        const endTime = schedule.shift_end || shiftInfo.end;

        agentSchedules.push({
          agent_id: agentId,
          agent_name: agentName,
          shift_type: shiftType,
          start_time: startTime,
          end_time: endTime,
          planned_hours: shiftInfo.hours,
          is_working: true
        });
      }

      // Sort by shift start time, then by name
      agentSchedules.sort((a, b) => {
        if (!a.is_working && b.is_working) return 1;
        if (a.is_working && !b.is_working) return -1;
        if (a.start_time === b.start_time) return a.agent_name.localeCompare(b.agent_name);
        return a.start_time.localeCompare(b.start_time);
      });

      setSchedules(agentSchedules);
    } catch (error) {
      console.error('Error fetching day details:', error);
    } finally {
      setLoading(false);
    }
  };

  const workingAgents = schedules.filter(s => s.is_working);
  const totalPlannedHours = workingAgents.reduce((sum, s) => sum + s.planned_hours, 0);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <Clock className="h-5 w-5" />
            Tagesübersicht: {format(date, 'EEEE, dd. MMMM yyyy', { locale: de })}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-12">
            <LoadingSpinner text="Lade Tagesdetails..." />
          </div>
        ) : schedules.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <AlertCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>Keine Agenten für diesen Tag gefunden</p>
          </div>
        ) : (
          <>
            {/* Summary Header */}
            <div className="grid grid-cols-3 gap-4 p-4 bg-muted/50 rounded-lg">
              <div className="text-center">
                <div className="text-sm text-muted-foreground">Agents gesamt</div>
                <div className="text-2xl font-bold">{schedules.length}</div>
              </div>
              <div className="text-center">
                <div className="text-sm text-muted-foreground">Im Dienst</div>
                <div className="text-2xl font-bold text-green-600">{workingAgents.length}</div>
              </div>
              <div className="text-center">
                <div className="text-sm text-muted-foreground">Geplante Stunden</div>
                <div className="text-2xl font-bold text-blue-600">{totalPlannedHours.toFixed(1)}h</div>
              </div>
            </div>

            {/* Excel-like Table */}
            <div className="flex-1 overflow-auto border rounded-lg">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted z-10">
                  <tr className="border-b">
                    <th className="text-left p-3 font-semibold">Agent</th>
                    <th className="text-center p-3 font-semibold">Schichttyp</th>
                    <th className="text-center p-3 font-semibold">Von</th>
                    <th className="text-center p-3 font-semibold">Bis</th>
                    <th className="text-center p-3 font-semibold">Stunden</th>
                    <th className="text-center p-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map((schedule, index) => (
                    <tr 
                      key={schedule.agent_id} 
                      className={`border-b hover:bg-accent/50 transition-colors ${
                        index % 2 === 0 ? 'bg-background' : 'bg-muted/20'
                      }`}
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{schedule.agent_name}</span>
                        </div>
                      </td>
                      <td className="text-center p-3">
                        {schedule.shift_type === 'nicht_geplant' ? (
                          <Badge variant="outline" className="bg-gray-100">
                            Nicht geplant
                          </Badge>
                        ) : schedule.shift_type === 'frei' ? (
                          <Badge variant="outline" className="bg-yellow-100">
                            Frei
                          </Badge>
                        ) : (
                          <Badge variant="default">
                            {SHIFT_LABELS[schedule.shift_type as keyof typeof SHIFT_LABELS] || schedule.shift_type}
                          </Badge>
                        )}
                      </td>
                      <td className="text-center p-3">
                        <span className="font-mono">{schedule.start_time}</span>
                      </td>
                      <td className="text-center p-3">
                        <span className="font-mono">{schedule.end_time}</span>
                      </td>
                      <td className="text-center p-3">
                        <span className="font-semibold">
                          {schedule.planned_hours > 0 ? `${schedule.planned_hours}h` : '-'}
                        </span>
                      </td>
                      <td className="text-center p-3">
                        {schedule.is_working ? (
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-green-500" />
                            <span className="text-xs text-green-600">Im Dienst</span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-gray-400" />
                            <span className="text-xs text-muted-foreground">
                              {schedule.shift_type === 'frei' ? 'Frei' : 'Nicht eingeplant'}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 bg-muted font-semibold">
                  <tr className="border-t-2">
                    <td className="p-3" colSpan={4}>Gesamt</td>
                    <td className="text-center p-3">{totalPlannedHours.toFixed(1)}h</td>
                    <td className="text-center p-3">
                      <Badge variant={workingAgents.length > 0 ? 'default' : 'destructive'}>
                        {workingAgents.length} von {schedules.length} im Dienst
                      </Badge>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
