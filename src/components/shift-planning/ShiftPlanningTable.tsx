import { Badge } from '@/components/ui/badge';
import { Users } from 'lucide-react';
import { DraggableShiftCell, DroppableCell, DraggableFreeDay } from './ShiftCell';
import { ShiftTemplate } from './ShiftTemplateSelector';
import { AgentWithSchedule, ShiftAssignment } from '@/hooks/useShiftPlanning';
import { format } from 'date-fns';

interface ShiftPlanningTableProps {
  filteredAgents: AgentWithSchedule[];
  weekDays: Date[];
  templates: ShiftTemplate[];
  assignments: Map<string, any[]>;
  filters: { viewMode: string };
  dragEnabled: boolean;
  onShiftClick: (date: string, template: ShiftTemplate) => void;
  onAgentScheduleClick: (agentName: string, schedule: any) => void;
}

export function ShiftPlanningTable({
  filteredAgents,
  weekDays,
  templates,
  assignments,
  filters,
  dragEnabled,
  onShiftClick,
  onAgentScheduleClick,
}: ShiftPlanningTableProps) {
  
  const getCellContent = (dayAssignments: any[], viewMode: string) => {
    if (dayAssignments.length === 0) {
      return <div className="text-sm text-muted-foreground text-center pt-3">-</div>;
    }

    const MAX_VISIBLE_STANDARD = 8;
    const MAX_VISIBLE_DETAILED = 5;

    switch (viewMode) {
      case 'compact':
        return (
          <Badge variant="secondary" className="text-sm whitespace-nowrap px-3 py-1">
            {dayAssignments.length} <Users className="h-4 w-4 ml-1 inline" />
          </Badge>
        );
      case 'detailed':
        const detailedVisible = dayAssignments.slice(0, MAX_VISIBLE_DETAILED);
        const detailedRemaining = dayAssignments.length - MAX_VISIBLE_DETAILED;
        return (
          <div className="text-sm space-y-2 w-full">
            {detailedVisible.map((assignment) => (
              <div key={assignment.agent_id} className="font-medium">
                <div className="truncate" title={assignment.agent_name}>
                  • {assignment.agent_name}
                </div>
                <div className="text-muted-foreground text-xs truncate">
                  {assignment.shift_start} - {assignment.shift_end}
                </div>
              </div>
            ))}
            {detailedRemaining > 0 && (
              <div className="text-xs text-muted-foreground font-semibold pt-2 border-t">
                +{detailedRemaining} weitere
              </div>
            )}
          </div>
        );
      default: // standard
        const visible = dayAssignments.slice(0, MAX_VISIBLE_STANDARD);
        const remaining = dayAssignments.length - MAX_VISIBLE_STANDARD;
        return (
          <div className="text-sm space-y-1 w-full">
            {visible.map((assignment) => (
              <div key={assignment.agent_id} className="font-medium truncate py-0.5" title={assignment.agent_name}>
                • {assignment.agent_name}
              </div>
            ))}
            {remaining > 0 && (
              <div className="text-xs text-muted-foreground font-semibold pt-2 border-t mt-2">
                +{remaining} weitere
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b bg-muted/30">
            <th className="p-3 text-left font-semibold sticky left-0 z-20 bg-background border-r min-w-[200px]">
              Agent
            </th>
            {weekDays.map((day) => (
              <th
                key={day.toISOString()}
                className="p-3 text-center font-semibold min-w-[140px] border-r last:border-r-0"
              >
                <div className="flex flex-col items-center gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">
                    {day.toLocaleDateString('de-DE', { weekday: 'short' })}
                  </span>
                  <span className="text-sm font-bold">
                    {day.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}
                  </span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filteredAgents.map((agent) => (
            <tr key={agent.id} className="border-b hover:bg-muted/20 transition-colors">
              <td className="p-3 font-medium sticky left-0 z-10 bg-background border-r">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">{agent.name}</span>
                  {agent.hasShiftsThisWeek && (
                    <Badge variant="outline" className="text-xs shrink-0">
                      Geplant
                    </Badge>
                  )}
                </div>
              </td>
              {weekDays.map((day) => {
                const dateStr = day.toISOString().split('T')[0];
                const schedule = agent.schedules.get(dateStr);
                const dayOfWeek = day.getDay() === 0 ? 7 : day.getDay();
                const isDayOff = schedule?.day_off === dayOfWeek;

                if (isDayOff) {
                  return (
                    <DroppableCell
                      key={dateStr}
                      agent={agent}
                      day={day}
                      schedule={schedule}
                      isDragEnabled={dragEnabled}
                    >
                      <DraggableFreeDay
                        agent={agent}
                        day={day}
                        schedule={schedule}
                        isDragEnabled={dragEnabled}
                      />
                    </DroppableCell>
                  );
                }

                if (!schedule) {
                  return (
                    <DroppableCell
                      key={dateStr}
                      agent={agent}
                      day={day}
                      schedule={null}
                      isDragEnabled={dragEnabled}
                    >
                      <div className="text-sm text-muted-foreground">-</div>
                    </DroppableCell>
                  );
                }

                // Find the template for this shift
                const template = templates.find(t => t.id === schedule.shift_type) || templates[0];
                
                return (
                  <DraggableShiftCell
                    key={dateStr}
                    agent={agent}
                    day={day}
                    schedule={schedule}
                    template={template}
                    isDragEnabled={dragEnabled}
                    onShiftClick={() => onAgentScheduleClick(agent.name, schedule)}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
