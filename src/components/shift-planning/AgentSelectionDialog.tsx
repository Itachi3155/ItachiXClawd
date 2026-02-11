import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Users, Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ShiftTemplate } from './ShiftTemplateSelector';

interface Agent {
  id: string;
  name: string;
  email: string;
  isSelected: boolean;
  currentShift?: string;
  hasConflict: boolean;
}

interface AgentSelectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  date: string;
  shiftTemplate: ShiftTemplate;
  onSave: () => void;
}

export function AgentSelectionDialog({
  open,
  onOpenChange,
  projectId,
  date,
  shiftTemplate,
  onSave
}: AgentSelectionDialogProps) {
  const [agents, setAgents] = useState<Agent[]>([]);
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
      // Get all agents in project
      const { data: projectAgents, error: agentsError } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner (
            id,
            name,
            email
          )
        `)
        .eq('project_id', projectId);

      if (agentsError) throw agentsError;

      // Get weekly schedules to check day off and existing assignments
      const dayOfWeek = new Date(date).getDay();
      const weekStart = new Date(date);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay() + (weekStart.getDay() === 0 ? -6 : 1));
      
      const { data: schedules } = await supabase
        .from('weekly_schedules')
        .select('agent_id, shift_type, day_off, work_days')
        .in('agent_id', projectAgents?.map((pa: any) => pa.users.id) || [])
        .lte('week_start', date)
        .gte('week_start', weekStart.toISOString().split('T')[0]);

      const agentList: Agent[] = (projectAgents || []).map((pa: any) => {
        const schedule = schedules?.find((s: any) => s.agent_id === pa.users.id);
        const isDayOff = schedule?.day_off === dayOfWeek;
        const workDays = schedule?.work_days || [1,2,3,4,5,6];
        const worksOnDay = workDays.includes(dayOfWeek);

        return {
          id: pa.users.id,
          name: pa.users.name,
          email: pa.users.email,
          isSelected: false,
          currentShift: schedule?.shift_type,
          hasConflict: isDayOff || !worksOnDay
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

  const toggleAgent = (agentId: string) => {
    setAgents(prev =>
      prev.map(agent =>
        agent.id === agentId ? { ...agent, isSelected: !agent.isSelected } : agent
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const selectedAgents = agents.filter(a => a.isSelected);
      
      if (selectedAgents.length === 0) {
        toast.error('Bitte mindestens einen Agenten auswählen');
        return;
      }

      // Get current user ID
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!currentUser) throw new Error('User not found');

      // Find or create week_start for this date
      const dateObj = new Date(date);
      const dayOfWeek = dateObj.getDay();
      const weekStart = new Date(dateObj);
      weekStart.setDate(dateObj.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1));
      const weekStartStr = weekStart.toISOString().split('T')[0];

      // Update or insert weekly schedules for selected agents
      for (const agent of selectedAgents) {
        // Check if schedule exists
        const { data: existingSchedule } = await supabase
          .from('weekly_schedules')
          .select('id')
          .eq('agent_id', agent.id)
          .eq('week_start', weekStartStr)
          .single();

        if (existingSchedule) {
          // Determine work_days based on template
          const isSaturdayShift = shiftTemplate.id.toLowerCase().includes('sa');
          const workDays = isSaturdayShift ? [1,2,3,4,5,6] : [1,2,3,4,5];
          
          // Update existing schedule
          await supabase
            .from('weekly_schedules')
            .update({
              shift_type: shiftTemplate.id,
              shift_start: shiftTemplate.start,
              shift_end: shiftTemplate.end,
              work_days: workDays,
              modified_by: currentUser.id,
              modified_at: new Date().toISOString()
            })
            .eq('id', existingSchedule.id);
        } else {
          // Determine work_days based on template
          const isSaturdayShift = shiftTemplate.id.toLowerCase().includes('sa');
          const workDays = isSaturdayShift ? [1,2,3,4,5,6] : [1,2,3,4,5];
          
          // Insert new schedule
          await supabase
            .from('weekly_schedules')
            .insert({
              agent_id: agent.id,
              week_start: weekStartStr,
              shift_type: shiftTemplate.id,
              shift_start: shiftTemplate.start,
              shift_end: shiftTemplate.end,
              break_start: '12:00',
              break_end: '12:30',
              day_off: 0, // Sunday default
              work_days: workDays,
              created_by: currentUser.id
            });
        }
      }

      toast.success(`${selectedAgents.length} Agenten zur ${shiftTemplate.name} hinzugefügt`);
      onSave();
      onOpenChange(false);
    } catch (error) {
      console.error('Error saving agents:', error);
      toast.error('Fehler beim Speichern');
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = agents.filter(a => a.isSelected).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Agenten für {shiftTemplate.name} auswählen
          </DialogTitle>
          <div className="text-sm text-muted-foreground">
            {new Date(date).toLocaleDateString('de-DE', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <Badge variant="outline" className={shiftTemplate.bgColor}>
              {shiftTemplate.start} - {shiftTemplate.end} ({shiftTemplate.hours}h)
            </Badge>
          </div>
        </DialogHeader>

        <ScrollArea className="h-[400px] pr-4">
          <div className="space-y-2">
            {loading ? (
              <div className="text-center py-8 text-muted-foreground">
                Lade Agenten...
              </div>
            ) : agents.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                Keine Agenten in diesem Projekt gefunden.
              </div>
            ) : (
              agents.map((agent) => (
                <div
                  key={agent.id}
                  className={`flex items-center gap-3 p-3 rounded-lg border-2 transition-all ${
                    agent.isSelected
                      ? 'bg-primary/5 border-primary'
                      : 'border-border hover:border-primary/50'
                  } ${agent.hasConflict ? 'opacity-50' : ''}`}
                >
                  <Checkbox
                    checked={agent.isSelected}
                    onCheckedChange={() => toggleAgent(agent.id)}
                    disabled={agent.hasConflict}
                  />
                  <div className="flex-1">
                    <div className="font-semibold">{agent.name}</div>
                    <div className="text-sm text-muted-foreground">{agent.email}</div>
                    {agent.currentShift && (
                      <Badge variant="secondary" className="mt-1 text-xs">
                        Aktuell: {agent.currentShift}
                      </Badge>
                    )}
                    {agent.hasConflict && (
                      <Badge variant="destructive" className="mt-1 text-xs ml-1">
                        Freier Tag
                      </Badge>
                    )}
                  </div>
                  {agent.isSelected && (
                    <Check className="h-5 w-5 text-primary" />
                  )}
                </div>
              ))
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="gap-2">
          <div className="flex-1 text-sm text-muted-foreground">
            {selectedCount} {selectedCount === 1 ? 'Agent' : 'Agenten'} ausgewählt
          </div>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            <X className="h-4 w-4 mr-2" />
            Abbrechen
          </Button>
          <Button onClick={handleSave} disabled={saving || selectedCount === 0}>
            <Check className="h-4 w-4 mr-2" />
            {saving ? 'Speichert...' : 'Speichern'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
