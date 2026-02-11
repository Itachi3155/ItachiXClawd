import { format, isSameDay } from 'date-fns';
import { ShiftTemplate } from './ShiftTemplateSelector';
import { ShiftAssignment, AgentWithSchedule } from '@/hooks/useShiftPlanning';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { DragItem, DropTarget } from './types';
import { AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

// Format time from "09:30:00" to "9:30"
const formatTime = (time: string | null | undefined): string => {
  if (!time) return '';
  const [hours, minutes] = time.split(':');
  const h = parseInt(hours, 10);
  return `${h}:${minutes}`;
};

interface DraggableShiftCellProps {
  agent: AgentWithSchedule;
  day: Date;
  schedule: ShiftAssignment;
  template: ShiftTemplate;
  isDragEnabled: boolean;
  onShiftClick: (date: string, template: ShiftTemplate) => void;
}

export function DraggableShiftCell({
  agent,
  day,
  schedule,
  template,
  isDragEnabled,
  onShiftClick
}: DraggableShiftCellProps) {
  const dayStr = format(day, 'yyyy-MM-dd');

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${agent.id}-${dayStr}`,
    data: {
      type: 'shift',
      agentId: agent.id,
      agentName: agent.name,
      date: dayStr,
      schedule
    } as DragItem,
    disabled: !isDragEnabled || schedule.is_sick
  });

  if (schedule.is_sick) {
    return (
      <div 
        className="bg-red-500 dark:bg-red-600 text-white px-2 py-1.5 rounded text-xs font-semibold transition-all hover:shadow-md w-full"
        title={schedule.sick_reason || 'Krank'}
      >
        <div className="truncate flex items-center gap-1">
          <AlertCircle className="h-3 w-3 flex-shrink-0" />
          <span>Krank</span>
        </div>
        <div className="text-[10px] opacity-80 mt-0.5 truncate">
          {schedule.sick_reason || 'Krankmeldung'}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      {...(isDragEnabled ? listeners : {})}
      {...(isDragEnabled ? attributes : {})}
      className={`${template.bgColor} ${template.color} px-2 py-1.5 rounded text-xs font-semibold transition-all hover:shadow-md w-full
        ${isDragEnabled ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}
        ${isDragging ? 'opacity-50 ring-2 ring-primary' : ''}`}
      onClick={!isDragEnabled ? () => onShiftClick(dayStr, template) : undefined}
      title={isDragEnabled
        ? 'Ziehen um Schicht zu tauschen'
        : `${template.name}: ${template.start} - ${template.end}`
      }
    >
      <div className="truncate">{template.name}</div>
      <div className="text-[10px] opacity-80 mt-0.5">
        {formatTime(schedule.shift_start)} - {formatTime(schedule.shift_end)}
      </div>
    </div>
  );
}

interface DraggableFreeDayProps {
  agent: AgentWithSchedule;
  day: Date;
  schedule: ShiftAssignment | null;
  isDragEnabled: boolean;
}

export function DraggableFreeDay({
  agent,
  day,
  schedule,
  isDragEnabled
}: DraggableFreeDayProps) {
  const dayStr = format(day, 'yyyy-MM-dd');
  const dayOfWeek = day.getDay() === 0 ? 7 : day.getDay();

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `free-${agent.id}-${dayStr}`,
    data: {
      type: 'shift',
      agentId: agent.id,
      agentName: agent.name,
      date: dayStr,
      schedule: schedule || { 
        agent_id: agent.id,
        agent_name: agent.name,
        shift_type: 'frei',
        shift_start: '00:00',
        shift_end: '00:00',
        planned_hours: 0,
        day_off: dayOfWeek,
        is_sick: false
      }
    } as DragItem,
    disabled: !isDragEnabled
  });

  return (
    <div
      ref={setNodeRef}
      {...(isDragEnabled ? listeners : {})}
      {...(isDragEnabled ? attributes : {})}
      className={`text-muted-foreground transition-all
        ${isDragEnabled ? 'cursor-grab active:cursor-grabbing hover:bg-muted/50 px-2 py-1.5 rounded' : ''}
        ${isDragging ? 'opacity-50 ring-2 ring-primary' : ''}`}
      title={isDragEnabled ? 'Ziehen um freien Tag zu tauschen' : undefined}
    >
      Frei
    </div>
  );
}

interface DroppableCellProps {
  agent: AgentWithSchedule;
  day: Date;
  schedule: ShiftAssignment | null;
  isDragEnabled: boolean;
  children: React.ReactNode;
}

export function DroppableCell({
  agent,
  day,
  schedule,
  isDragEnabled,
  children
}: DroppableCellProps) {
  const dayStr = format(day, 'yyyy-MM-dd');

  const { setNodeRef, isOver } = useDroppable({
    id: `drop-${agent.id}-${dayStr}`,
    data: {
      agentId: agent.id,
      date: dayStr,
      currentSchedule: schedule
    } as DropTarget,
    disabled: !isDragEnabled
  });

  const dayOfWeek = day.getDay() === 0 ? 7 : day.getDay();
  const isDayOff = schedule && schedule.day_off === dayOfWeek;
  const isSick = schedule?.is_sick;

  return (
    <td
      ref={setNodeRef}
      className={`border p-2 text-center text-sm transition-colors bg-background
        ${isSameDay(day, new Date()) ? 'bg-primary/5' : ''}
        ${isDayOff ? 'bg-muted/50' : ''}
        ${isOver ? 'bg-primary/20 ring-2 ring-primary' : ''}
        ${isDragEnabled && !schedule && !isDayOff ? 'bg-muted/30' : ''}`}
    >
      {children}
    </td>
  );
}
