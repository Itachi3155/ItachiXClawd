import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Calendar, Save, X, AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SHIFT_TEMPLATES, ShiftTemplate } from './ShiftTemplateSelector';

interface AgentDayAssignment {
  agent_id: string;
  agent_name: string;
  current_shift_type?: string;
  current_shift_start?: string;
  current_shift_end?: string;
  is_day_off: boolean;
  day_off_number: number;
  selected_shift?: string;
  is_modified: boolean;
}

interface DayPlanningDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  date: Date;
  onSave: () => void;
}

export function DayPlanningDialog({
  open,
  onOpenChange,
  projectId,
  date,
  onSave
}: DayPlanningDialogProps) {
  const [agents, setAgents] = useState<AgentDayAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      fetchAgents();
    }
  }, [open, projectId, date]);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const dayOfWeek = date.getDay();
      const dateStr = date.toISOString().split('T')[0];
      
      // Calculate week start for this date
      const weekStart = new Date(date);
      weekStart.setDate(date.getDate() - date.getDay() + (date.getDay() === 0 ? -6 : 1));
      const weekStartStr = weekStart.toISOString().split('T')[0];

      // Get all agents in project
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

      const agentIds = projectAgents?.map((pa: any) => pa.users.id) || [];

      // Get weekly schedules
      const { data: schedules } = await supabase
        .from('weekly_schedules')
        .select('*')
        .in('agent_id', agentIds)
        .lte('week_start', dateStr)
        .gte('week_start', weekStartStr);

      const agentList: AgentDayAssignment[] = (projectAgents || []).map((pa: any) => {
        const schedule = schedules?.find((s: any) => s.agent_id === pa.users.id);
        const isDayOff = schedule?.day_off === dayOfWeek;
        const workDays = schedule?.work_days || [1,2,3,4,5,6];
        const worksOnDay = workDays.includes(dayOfWeek);

        return {
          agent_id: pa.users.id,
          agent_name: pa.users.name,
          current_shift_type: schedule?.shift_type,
          current_shift_start: schedule?.shift_start,
          current_shift_end: schedule?.shift_end,
          is_day_off: isDayOff || !worksOnDay,
          day_off_number: schedule?.day_off || -1,
          selected_shift: !isDayOff && worksOnDay ? schedule?.shift_type : undefined,
          is_modified: false
        };
      });

      setAgents(agentList);
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast.error('Fehler beim Laden der Agenten');
    } finally {
      setLoading(false);
    }
  };

  const handleShiftChange = (agentId: string, shiftType: string) => {
    setAgents(prev =>
      prev.map(agent =>
        agent.agent_id === agentId
          ? { 
              ...agent, 
              selected_shift: shiftType === 'none' ? undefined : shiftType,
              is_modified: true 
            }
          : agent
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!currentUser) throw new Error('User not found');

      const modifiedAgents = agents.filter(a => a.is_modified);

      if (modifiedAgents.length === 0) {
        toast.info('Keine Änderungen vorgenommen');
        onOpenChange(false);
        return;
      }

      const dayOfWeek = date.getDay();
      const weekStart = new Date(date);
      weekStart.setDate(date.getDate() - date.getDay() + (date.getDay() === 0 ? -6 : 1));
      const weekStartStr = weekStart.toISOString().split('T')[0];

      for (const agent of modifiedAgents) {
        // Check if schedule exists
        const { data: existingSchedule } = await supabase
          .from('weekly_schedules')
          .select('id')
          .eq('agent_id', agent.agent_id)
          .eq('week_start', weekStartStr)
          .single();

        const template = SHIFT_TEMPLATES.find(t => t.id === agent.selected_shift);

        if (existingSchedule) {
          // Update existing schedule
          await supabase
            .from('weekly_schedules')
            .update({
              shift_type: agent.selected_shift || 'frei',
              shift_start: template?.start || null,
              shift_end: template?.end || null,
              work_days: agent.selected_shift 
                ? [...(agent.is_day_off ? [] : [dayOfWeek]), ...Array.from({length: 7}, (_, i) => i).filter(d => d !== dayOfWeek && d !== agent.day_off_number)]
                : Array.from({length: 7}, (_, i) => i).filter(d => d !== agent.day_off_number),
              modified_by: currentUser.id,
              modified_at: new Date().toISOString()
            })
            .eq('id', existingSchedule.id);
        } else {
          // Insert new schedule
          await supabase
            .from('weekly_schedules')
            .insert({
              agent_id: agent.agent_id,
              week_start: weekStartStr,
              shift_type: agent.selected_shift || 'frei',
              shift_start: template?.start || null,
              shift_end: template?.end || null,
              break_start: '12:00',
              break_end: '12:30',
              day_off: agent.day_off_number >= 0 ? agent.day_off_number : 0,
              work_days: agent.selected_shift ? [dayOfWeek] : [],
              created_by: currentUser.id
            });
        }
      }

      const overtimeCount = modifiedAgents.filter(a => a.is_day_off && a.selected_shift).length;
      
      toast.success(
        `${modifiedAgents.length} ${modifiedAgents.length === 1 ? 'Agent' : 'Agenten'} umgeplant${
          overtimeCount > 0 ? ` (${overtimeCount} als Überstunden)` : ''
        }`
      );
      
      onSave();
      onOpenChange(false);
    } catch (error) {
      console.error('Error saving:', error);
      toast.error('Fehler beim Speichern');
    } finally {
      setSaving(false);
    }
  };

  const modifiedCount = agents.filter(a => a.is_modified).length;
  const overtimeCount = agents.filter(a => a.is_day_off && a.selected_shift).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Tagesplanung für {date.toLocaleDateString('de-DE', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </DialogTitle>
        </DialogHeader>

        {overtimeCount > 0 && (
          <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <div className="text-sm text-amber-900">
              <strong>{overtimeCount}</strong> {overtimeCount === 1 ? 'Agent wird' : 'Agenten werden'} an einem freien Tag eingeplant (Überstunden)
            </div>
          </div>
        )}

        <ScrollArea className="max-h-[500px] pr-4">
          <div className="space-y-3">
            {loading ? (
              <div className="text-center py-8 text-muted-foreground">
                Lade Agenten...
              </div>
            ) : agents.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                Keine Agenten in diesem Projekt gefunden.
              </div>
            ) : (
              agents.map((agent) => {
                const currentTemplate = SHIFT_TEMPLATES.find(t => t.id === agent.current_shift_type);
                const selectedTemplate = SHIFT_TEMPLATES.find(t => t.id === agent.selected_shift);

                return (
                  <div
                    key={agent.agent_id}
                    className={`p-4 rounded-lg border-2 transition-all ${
                      agent.is_modified ? 'border-primary bg-primary/5' : 'border-border'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="font-semibold text-lg">{agent.agent_name}</div>
                        
                        <div className="flex items-center gap-2 mt-2">
                          {agent.is_day_off && (
                            <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                              Freier Tag
                            </Badge>
                          )}
                          {currentTemplate && (
                            <Badge variant="secondary" className="text-xs">
                              Aktuell: {currentTemplate.name} ({currentTemplate.start}-{currentTemplate.end})
                            </Badge>
                          )}
                        </div>

                        {agent.is_day_off && agent.selected_shift && (
                          <div className="flex items-center gap-2 mt-2 text-sm text-amber-700">
                            <AlertTriangle className="h-4 w-4" />
                            Wird als Überstunden eingeplant
                          </div>
                        )}
                      </div>

                      <div className="w-[200px]">
                        <Select
                          value={agent.selected_shift || 'none'}
                          onValueChange={(value) => handleShiftChange(agent.agent_id, value)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Schicht wählen" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Keine Schicht / Frei</SelectItem>
                            {SHIFT_TEMPLATES.map((template) => (
                              <SelectItem key={template.id} value={template.id}>
                                {template.name} ({template.start}-{template.end})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="gap-2">
          <div className="flex-1 text-sm text-muted-foreground">
            {modifiedCount > 0 && (
              <span>{modifiedCount} Änderung{modifiedCount !== 1 ? 'en' : ''}</span>
            )}
          </div>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            <X className="h-4 w-4 mr-2" />
            Abbrechen
          </Button>
          <Button onClick={handleSave} disabled={saving || modifiedCount === 0}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Speichert...' : 'Speichern'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
