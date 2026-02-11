import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Badge } from '@/components/ui/badge';
import { Users, Coffee, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { LivePauseIndicator } from './LivePauseIndicator';

interface AgentSchedule {
  agent_id: string;
  agent_name: string;
  shift_type: string;
  shift_start: string;
  shift_end: string;
  planned_hours: number;
  is_working: boolean;
  has_planned_shift?: boolean;
  actual_start?: string;
  current_status: string;
  work_session?: any;
}

interface DraggableAgentRowProps {
  schedule: AgentSchedule;
  index: number;
  timeSlots: string[];
  onAgentClick: (schedule: AgentSchedule) => void;
  getStatusBadge: (status: string) => JSX.Element;
  calculatePosition: (time: string) => number;
  calculateWidth: (start: string, end: string) => number;
  SHIFT_COLORS: Record<string, string>;
  SHIFT_LABELS: Record<string, string>;
}

export function DraggableAgentRow({
  schedule,
  index,
  timeSlots,
  onAgentClick,
  getStatusBadge,
  calculatePosition,
  calculateWidth,
  SHIFT_COLORS,
  SHIFT_LABELS,
}: DraggableAgentRowProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: schedule.agent_id,
  });
  
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: schedule.agent_id,
  });

  return (
    <div 
      ref={setDropRef}
      className={`grid grid-cols-[200px_80px_80px_80px_1fr] gap-2 border-b transition-colors ${
        index % 2 === 0 ? 'bg-background' : 'bg-muted/20'
      } ${isOver ? 'bg-primary/10' : ''}`}
    >
      <div 
        className="p-2 cursor-pointer"
        onClick={(e) => {
          e.stopPropagation();
          onAgentClick(schedule);
        }}
      >
        <div className="flex items-center gap-2">
          <Users className="h-3 w-3 text-muted-foreground flex-shrink-0" />
          <span className="font-medium text-xs truncate">{schedule.agent_name}</span>
        </div>
        <div className="mt-1">
          {getStatusBadge(schedule.current_status)}
        </div>
      </div>
      <div className="p-2 flex flex-col justify-center items-center gap-1">
        <div className="text-xs tabular-nums text-muted-foreground">{schedule.shift_start}</div>
        {schedule.actual_start && (
          <div className="text-primary font-semibold text-xs tabular-nums">
            {format(new Date(schedule.actual_start), 'HH:mm')}
          </div>
        )}
        {schedule.work_session?.small_pauses && schedule.work_session.small_pauses.length > 0 && (
          <LivePauseIndicator pauses={schedule.work_session.small_pauses} type="small" />
        )}
      </div>
      <div className="p-2 flex flex-col justify-center items-center gap-1">
        <div className="text-xs tabular-nums text-muted-foreground">{schedule.shift_end}</div>
        {schedule.work_session?.end_time && (
          <div className="text-primary font-semibold text-xs tabular-nums">
            {format(new Date(schedule.work_session.end_time), 'HH:mm')}
          </div>
        )}
        {schedule.work_session?.large_pauses && schedule.work_session.large_pauses.length > 0 && (
          <LivePauseIndicator pauses={schedule.work_session.large_pauses} type="large" />
        )}
      </div>
      <div className="p-2 flex flex-col justify-center items-center">
        <div className="font-semibold text-muted-foreground text-xs tabular-nums">
          {schedule.planned_hours > 0 ? `${schedule.planned_hours}h` : '-'}
        </div>
        {schedule.work_session?.net_hours !== undefined && (
          <div className="text-primary font-semibold mt-0.5 text-xs tabular-nums">
            {schedule.work_session.net_hours.toFixed(1)}h
          </div>
        )}
      </div>
      <div className="relative h-12 border-l flex items-center">
        {/* Time grid */}
        <div className="absolute inset-0 flex">
          {timeSlots.map((_, idx) => (
            <div key={idx} className="flex-1 border-r border-muted/30" />
          ))}
        </div>
        
        {/* Shift bar - draggable - zeige geplante Schichten immer */}
        {(schedule.has_planned_shift || schedule.is_working) && schedule.shift_start !== '-' && (
          <div
            ref={setNodeRef}
            {...listeners}
            {...attributes}
            className={`absolute h-full border flex items-center justify-center text-[10px] font-semibold cursor-grab hover:shadow-lg transition-shadow ${SHIFT_COLORS[schedule.shift_type as keyof typeof SHIFT_COLORS] || 'bg-muted text-muted-foreground border-border'} ${
              isDragging ? 'opacity-50 cursor-grabbing' : ''
            } ${!schedule.is_working ? 'opacity-60' : ''}`}
            style={{
              left: `${calculatePosition(schedule.shift_start)}%`,
              width: `${calculateWidth(schedule.shift_start, schedule.shift_end)}%`,
              zIndex: isDragging ? 50 : 10,
            }}
            title="Ziehen auf anderen Agenten um Schichten zu tauschen"
          >
            {SHIFT_LABELS[schedule.shift_type as keyof typeof SHIFT_LABELS] || schedule.shift_type}
          </div>
        )}

        {/* Progress bar for actual work time */}
        {schedule.work_session?.start_time && (
          <>
            {/* Produktivzeit - grüner Balken */}
            <div
              className="absolute h-full bg-green-500/70 border-l-2 border-green-600"
              style={{
                left: `${calculatePosition(format(new Date(schedule.work_session.start_time), 'HH:mm'))}%`,
                width: `${Math.min(
                  schedule.work_session.end_time 
                    ? calculateWidth(
                        format(new Date(schedule.work_session.start_time), 'HH:mm'),
                        format(new Date(schedule.work_session.end_time), 'HH:mm')
                      )
                    : calculateWidth(
                        format(new Date(schedule.work_session.start_time), 'HH:mm'),
                        format(new Date(), 'HH:mm')
                      ),
                  calculateWidth(schedule.shift_start, schedule.shift_end)
                )}%`,
                zIndex: 20,
              }}
            />
            
            {/* Kleine Pausen - gelbe Balken */}
            {schedule.work_session.small_pauses && Array.isArray(schedule.work_session.small_pauses) && 
              schedule.work_session.small_pauses.map((pause: any, idx: number) => (
                <div
                  key={`small-pause-${idx}`}
                  className="absolute h-full bg-yellow-500/80 border-l-2 border-yellow-600"
                  style={{
                    left: `${calculatePosition(format(new Date(pause.start), 'HH:mm'))}%`,
                    width: `${calculateWidth(
                      format(new Date(pause.start), 'HH:mm'),
                      format(new Date(pause.end), 'HH:mm')
                    )}%`,
                    zIndex: 30,
                  }}
                />
              ))
            }
            
            {/* Große Pausen - orange Balken */}
            {schedule.work_session.large_pauses && Array.isArray(schedule.work_session.large_pauses) && 
              schedule.work_session.large_pauses.map((pause: any, idx: number) => (
                <div
                  key={`large-pause-${idx}`}
                  className="absolute h-full bg-orange-500/80 border-l-2 border-orange-600"
                  style={{
                    left: `${calculatePosition(format(new Date(pause.start), 'HH:mm'))}%`,
                    width: `${calculateWidth(
                      format(new Date(pause.start), 'HH:mm'),
                      format(new Date(pause.end), 'HH:mm')
                    )}%`,
                    zIndex: 30,
                  }}
                />
              ))
            }
            
            {/* Aktive Pause - animiert */}
            {schedule.work_session.current_pause_start && (
              <div
                className="absolute h-full bg-orange-500/90 border-l-2 border-orange-600 animate-pulse"
                style={{
                  left: `${calculatePosition(format(new Date(schedule.work_session.current_pause_start), 'HH:mm'))}%`,
                  width: `${calculateWidth(
                    format(new Date(schedule.work_session.current_pause_start), 'HH:mm'),
                    format(new Date(), 'HH:mm')
                  )}%`,
                  zIndex: 40,
                }}
              />
            )}
          </>
        )}
        
        {/* Spezial-Status (Frei, Krank, etc.) - nur wenn KEINE geplante Schicht */}
        {!schedule.is_working && !schedule.has_planned_shift && (
          <div className={`absolute h-full w-full border flex items-center justify-center text-xs font-semibold ${SHIFT_COLORS[schedule.shift_type as keyof typeof SHIFT_COLORS] || 'bg-muted text-muted-foreground border-border'}`}>
            {SHIFT_LABELS[schedule.shift_type as keyof typeof SHIFT_LABELS] || schedule.shift_type}
          </div>
        )}
      </div>
    </div>
  );
}
