import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { UserPlus, UserMinus, AlertTriangle, CheckCircle } from 'lucide-react';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';

interface ShiftDetails {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  required_agents: number;
  skill_requirement: string | null;
}

interface AssignedAgent {
  id: string;
  agent_id: string;
  agent_name: string;
  status: string;
}

interface AvailableAgent {
  agent_id: string;
  agent_name: string;
  priority_score: number;
  conflict_reason: string | null;
}

interface ShiftAssignmentModalProps {
  shiftId: string;
  onClose: () => void;
  onUpdate: () => void;
}

export function ShiftAssignmentModal({ shiftId, onClose, onUpdate }: ShiftAssignmentModalProps) {
  const [shiftDetails, setShiftDetails] = useState<ShiftDetails | null>(null);
  const [assignedAgents, setAssignedAgents] = useState<AssignedAgent[]>([]);
  const [availableAgents, setAvailableAgents] = useState<AvailableAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    fetchData();
  }, [shiftId]);

  const fetchData = async () => {
    try {
      setLoading(true);

      // Fetch shift details
      const { data: shiftData, error: shiftError } = await supabase
        .from('shift_plans')
        .select('*')
        .eq('id', shiftId)
        .single();

      if (shiftError) throw shiftError;
      setShiftDetails(shiftData);

      // Fetch assigned agents
      const { data: assignedData, error: assignedError } = await supabase
        .from('shift_assignments')
        .select(`
          id,
          agent_id,
          status,
          users:agent_id (name)
        `)
        .eq('shift_id', shiftId);

      if (assignedError) throw assignedError;
      
      const assigned = assignedData.map((a: any) => ({
        id: a.id,
        agent_id: a.agent_id,
        agent_name: a.users?.name || 'Unknown',
        status: a.status
      }));
      setAssignedAgents(assigned);

      // Fetch available agents
      const { data: availableData, error: availableError } = await supabase
        .rpc('get_available_agents_for_shift', {
          p_shift_id: shiftId
        });

      if (availableError) throw availableError;
      setAvailableAgents(availableData || []);

    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Fehler beim Laden der Schichtdaten');
    } finally {
      setLoading(false);
    }
  };

  const handleAssignAgent = async (agentId: string) => {
    try {
      setUpdating(true);

      const { error } = await supabase
        .from('shift_assignments')
        .insert({
          shift_id: shiftId,
          agent_id: agentId,
          status: 'planned'
        });

      if (error) throw error;

      toast.success('Agent erfolgreich zugewiesen');
      await fetchData();
      onUpdate();
    } catch (error) {
      console.error('Error assigning agent:', error);
      toast.error('Fehler beim Zuweisen des Agents');
    } finally {
      setUpdating(false);
    }
  };

  const handleUnassignAgent = async (assignmentId: string) => {
    try {
      setUpdating(true);

      const { error } = await supabase
        .from('shift_assignments')
        .delete()
        .eq('id', assignmentId);

      if (error) throw error;

      toast.success('Agent erfolgreich entfernt');
      await fetchData();
      onUpdate();
    } catch (error) {
      console.error('Error unassigning agent:', error);
      toast.error('Fehler beim Entfernen des Agents');
    } finally {
      setUpdating(false);
    }
  };

  if (loading || !shiftDetails) {
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent className="max-w-2xl">
          <LoadingSpinner text="Lade Schichtdetails..." />
        </DialogContent>
      </Dialog>
    );
  }

  const coveragePercent = shiftDetails.required_agents > 0
    ? (assignedAgents.length / shiftDetails.required_agents) * 100
    : 0;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>
              Schicht: {shiftDetails.start_time.substring(0, 5)} - {shiftDetails.end_time.substring(0, 5)}
            </span>
            <Badge variant={coveragePercent >= 100 ? 'default' : 'destructive'}>
              {assignedAgents.length}/{shiftDetails.required_agents} Agents
            </Badge>
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            {new Date(shiftDetails.date).toLocaleDateString('de-DE', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })}
          </p>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-4">
          {/* Assigned Agents */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Zugewiesene Agents</h3>
              <Badge variant="outline">{assignedAgents.length}</Badge>
            </div>
            <ScrollArea className="h-[300px] border rounded-md p-3">
              {assignedAgents.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  Noch keine Agents zugewiesen
                </div>
              ) : (
                <div className="space-y-2">
                  {assignedAgents.map((agent) => (
                    <div
                      key={agent.id}
                      className="flex items-center justify-between p-2 rounded-md bg-muted/50"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-green-600" />
                        <span className="text-sm">{agent.agent_name}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleUnassignAgent(agent.id)}
                        disabled={updating}
                      >
                        <UserMinus className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Available Agents */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Verfügbare Agents</h3>
              <Badge variant="outline">{availableAgents.length}</Badge>
            </div>
            <ScrollArea className="h-[300px] border rounded-md p-3">
              {availableAgents.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  Keine weiteren Agents verfügbar
                </div>
              ) : (
                <div className="space-y-2">
                  {availableAgents.map((agent) => (
                    <div
                      key={agent.agent_id}
                      className="flex items-center justify-between p-2 rounded-md bg-muted/50"
                    >
                      <div className="flex items-center gap-2 flex-1">
                        {agent.conflict_reason ? (
                          <AlertTriangle className="w-4 h-4 text-orange-600 flex-shrink-0" />
                        ) : (
                          <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm truncate">{agent.agent_name}</div>
                          {agent.conflict_reason && (
                            <div className="text-xs text-orange-600 truncate">
                              {agent.conflict_reason}
                            </div>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleAssignAgent(agent.agent_id)}
                        disabled={updating || !!agent.conflict_reason}
                      >
                        <UserPlus className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
