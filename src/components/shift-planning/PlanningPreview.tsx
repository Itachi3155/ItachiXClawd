import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Eye, Calendar, Clock, CheckCircle, XCircle } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

interface AgentSchedule {
  shiftType?: string;
  shiftStart?: string;
  shiftEnd?: string;
  workDays?: number[];
}

interface Agent {
  id: string;
  name: string;
  hasConflict?: boolean;
  conflictReason?: string;
  currentSchedule?: AgentSchedule;
}

interface PlanningPreviewProps {
  selectedAgents: Agent[];
  action: 'assign' | 'free' | 'override';
  details?: string;
}

const WEEKDAY_NAMES: Record<number, string> = {
  0: 'So',
  1: 'Mo',
  2: 'Di',
  3: 'Mi',
  4: 'Do',
  5: 'Fr',
  6: 'Sa',
};

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0]; // Mo-So

export function PlanningPreview({ selectedAgents, action, details }: PlanningPreviewProps) {
  if (selectedAgents.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Eye className="h-4 w-4" />
            Vorschau
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground text-center py-8">
            Wählen Sie Agenten aus, um eine Vorschau zu sehen
          </p>
        </CardContent>
      </Card>
    );
  }

  const actionLabels = {
    assign: 'Schicht zuweisen',
    free: 'Freie Tage setzen',
    override: 'Tag ueberschreiben'
  };

  const agentsWithSchedule = selectedAgents.filter(a => a.currentSchedule?.shiftType);
  const agentsWithoutSchedule = selectedAgents.filter(a => !a.currentSchedule?.shiftType);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Eye className="h-4 w-4" />
          Vorschau
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="text-sm font-medium mb-2">Aktion</div>
          <Badge variant="secondary">{actionLabels[action]}</Badge>
        </div>

        {details && (
          <div>
            <div className="text-sm font-medium mb-2">Zeitraum</div>
            <p className="text-sm text-muted-foreground">{details}</p>
          </div>
        )}

        <div>
          <div className="text-sm font-medium mb-2">
            Ausgewaehlte Agenten ({selectedAgents.length})
          </div>
          
          <ScrollArea className="h-[280px] pr-2">
            <div className="space-y-3">
              {/* Agents with existing schedule */}
              {agentsWithSchedule.map((agent) => (
                <div 
                  key={agent.id} 
                  className="rounded-lg border bg-card p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{agent.name}</span>
                    {agent.hasConflict && (
                      <Badge variant="destructive" className="text-xs">
                        {agent.conflictReason}
                      </Badge>
                    )}
                  </div>
                  
                  {agent.currentSchedule && (
                    <>
                      {/* Current Shift */}
                      <div className="flex items-center gap-2 text-sm">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        <Badge variant="outline" className="font-normal">
                          {agent.currentSchedule.shiftType}
                        </Badge>
                        <span className="text-muted-foreground text-xs">
                          {agent.currentSchedule.shiftStart} - {agent.currentSchedule.shiftEnd}
                        </span>
                      </div>
                      
                      {/* Work Days */}
                      <div className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        <div className="flex gap-1">
                          {ALL_DAYS.map((day) => {
                            const isWorkDay = agent.currentSchedule?.workDays?.includes(day);
                            return (
                              <div
                                key={day}
                                className={`w-6 h-6 rounded text-xs flex items-center justify-center font-medium ${
                                  isWorkDay
                                    ? 'bg-green-500/20 text-green-600 dark:text-green-400 border border-green-500/30'
                                    : 'bg-muted text-muted-foreground'
                                }`}
                                title={isWorkDay ? 'Arbeitstag' : 'Frei'}
                              >
                                {WEEKDAY_NAMES[day]}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ))}

              {/* Agents without schedule */}
              {agentsWithoutSchedule.length > 0 && (
                <div className="rounded-lg border border-dashed bg-muted/30 p-3">
                  <div className="text-sm font-medium mb-2 text-muted-foreground">
                    Noch nicht geplant ({agentsWithoutSchedule.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {agentsWithoutSchedule.map((agent) => (
                      <Badge key={agent.id} variant="outline" className="text-xs">
                        {agent.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Summary */}
        <div className="pt-2 border-t space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle className="h-3.5 w-3.5 text-green-500" />
            <span>{agentsWithSchedule.length} bereits geplant</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <XCircle className="h-3.5 w-3.5 text-amber-500" />
            <span>{agentsWithoutSchedule.length} noch offen</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
