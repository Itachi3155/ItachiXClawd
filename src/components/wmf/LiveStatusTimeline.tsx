import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { Calendar as CalendarIcon, Clock, Users } from 'lucide-react';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { Badge } from '@/components/ui/badge';
import { AgentWorkDetailModal } from './AgentWorkDetailModal';
import { ShiftSwapConfirmDialog } from './ShiftSwapConfirmDialog';
import { DraggableAgentRow } from './DraggableAgentRow';
import { DndContext, DragEndEvent, DragStartEvent, DragOverlay, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

import { SHIFT_COLORS, SHIFT_LABELS } from '@/lib/constants/shiftColors';
import { timeTrackingService } from '@/services/timeTrackingService';

interface WorkSessionData {
  start_time?: string;
  end_time?: string;
  status: string;
  net_hours: number;
  gross_hours: number;
  current_pause_start?: string;
  small_pauses?: any[];
  large_pauses?: any[];
}

interface AgentSchedule {
  agent_id: string;
  agent_name: string;
  shift_type: string;
  shift_start: string;
  shift_end: string;
  planned_hours: number;
  is_working: boolean;
  actual_start?: string;
  current_status: string;
  work_session?: WorkSessionData;
}

interface LiveStatusTimelineProps {
  projectId: string;
}

// Shift times now come from the RPC function with proper fallbacks





export function LiveStatusTimeline({ projectId }: LiveStatusTimelineProps) {
  const [schedules, setSchedules] = useState<AgentSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAgent, setSelectedAgent] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [plannedDates, setPlannedDates] = useState<Date[]>([]);
  const [swapDialog, setSwapDialog] = useState<{
    isOpen: boolean;
    sourceAgentId: string;
    targetAgentId: string;
    sourceAgentName: string;
    targetAgentName: string;
  } | null>(null);
  const [draggedAgentId, setDraggedAgentId] = useState<string | null>(null);
  
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  useEffect(() => {
    fetchSchedules();
    
    // Set up real-time subscription for work sessions with date filter
    const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
    const channel = supabase
      .channel(`timeline-work-sessions-${selectedDateStr}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'work_sessions',
          filter: `date=eq.${selectedDateStr}`
        },
        () => {
          fetchSchedules();
        }
      )
      .subscribe();
    
    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, selectedDate]);

  const fetchSchedules = async () => {
    try {
      // Use the RPC function for consistent data with the table
      const liveStatusData = await timeTrackingService.getWMFLiveStatus(projectId, selectedDate);
      
      // Transform RPC data to AgentSchedule format
      const agentSchedules: AgentSchedule[] = liveStatusData.map(agent => {
        const isSick = agent.is_sick;
        const isDayOff = agent.shift_type?.toLowerCase() === 'frei';
        const isNotPlanned = !agent.shift_type || agent.shift_type === 'nicht_geplant';
        
        // Agent hat eine aktive oder beendete Session
        const hasActiveSession = !!agent.start_time && !agent.end_time;
        const hasCompletedSession = !!agent.start_time && !!agent.end_time;
        
        // Geplante Schicht vorhanden (unabhaengig ob eingeloggt)
        const hasPlannedShift = !!agent.shift_start && !isSick && !isDayOff && !isNotPlanned;
        
        let currentStatus = agent.status || 'logged_out';
        if (isSick) currentStatus = 'krank';
        else if (isDayOff) currentStatus = 'frei';
        else if (isNotPlanned) currentStatus = 'nicht_geplant';
        
        return {
          agent_id: agent.agent_id,
          agent_name: agent.agent_name,
          shift_type: isSick ? 'krank' : (agent.shift_type || 'nicht_geplant'),
          shift_start: agent.shift_start ? agent.shift_start.slice(0, 5) : '-',
          shift_end: agent.shift_end ? agent.shift_end.slice(0, 5) : '-',
          planned_hours: agent.planned_hours || 0,
          is_working: (hasActiveSession || hasCompletedSession) && !isSick && !isDayOff,
          has_planned_shift: hasPlannedShift,
          actual_start: agent.start_time || undefined,
          current_status: currentStatus,
          work_session: agent.start_time ? {
            start_time: agent.start_time,
            end_time: agent.end_time || undefined,
            status: agent.status,
            net_hours: agent.net_hours || 0,
            gross_hours: agent.gross_hours || 0,
            current_pause_start: agent.current_pause_start || undefined,
            small_pauses: Array.isArray(agent.small_pauses) ? agent.small_pauses : [],
            large_pauses: Array.isArray(agent.large_pauses) ? agent.large_pauses : []
          } : undefined
        };
      });

      // Sort by shift start time first, then by name
      agentSchedules.sort((a, b) => {
        const timeA = a.shift_start === '-' ? '99:99' : a.shift_start;
        const timeB = b.shift_start === '-' ? '99:99' : b.shift_start;
        
        if (timeA !== timeB) {
          return timeA.localeCompare(timeB);
        }
        return a.agent_name.localeCompare(b.agent_name);
      });

      setSchedules(agentSchedules);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching schedules:', error);
      setLoading(false);
    }
  };

  const isDateDisabled = (date: Date) => {
    // Nur Sonntage deaktivieren (Tag 0)
    return date.getDay() === 0;
  };

  const generateTimeSlots = () => {
    const slots = [];
    for (let hour = 7; hour <= 21; hour++) {
      slots.push(`${hour.toString().padStart(2, '0')}:00`);
    }
    return slots;
  };

  const timeSlots = generateTimeSlots();

  const calculatePosition = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    const totalMinutes = hours * 60 + minutes;
    const startMinutes = 7 * 60;
    const endMinutes = 21 * 60;
    const rangeMinutes = endMinutes - startMinutes;
    return ((totalMinutes - startMinutes) / rangeMinutes) * 100;
  };

  const calculateWidth = (start: string, end: string) => {
    const startPos = calculatePosition(start);
    const endPos = calculatePosition(end);
    return endPos - startPos;
  };

  const handleDragStart = (event: DragStartEvent) => {
    setDraggedAgentId(event.active.id as string);
  };

  const getCurrentTimePosition = () => {
    const now = new Date();
    const currentTime = format(now, 'HH:mm');
    return calculatePosition(currentTime);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    
    setDraggedAgentId(null);
    
    if (!over || active.id === over.id) return;
    
    const sourceAgentId = active.id as string;
    const targetAgentId = over.id as string;
    
    const sourceSchedule = schedules.find(s => s.agent_id === sourceAgentId);
    const targetSchedule = schedules.find(s => s.agent_id === targetAgentId);
    
    if (!sourceSchedule || !targetSchedule) return;
    
    // Open swap confirmation dialog
    setSwapDialog({
      isOpen: true,
      sourceAgentId,
      targetAgentId,
      sourceAgentName: sourceSchedule.agent_name,
      targetAgentName: targetSchedule.agent_name,
    });
  };

  const handleSwapConfirm = async (swapWholeWeek: boolean) => {
    if (!swapDialog) return;
    
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      
      // Get both agents' weekly schedules
      const { data: schedules, error: fetchError } = await supabase
        .from('weekly_schedules')
        .select('*')
        .in('agent_id', [swapDialog.sourceAgentId, swapDialog.targetAgentId])
        .lte('week_start', dateStr)
        .gte('week_start', format(new Date(selectedDate.getTime() - 7 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'));
      
      if (fetchError) throw fetchError;
      
      const sourceSchedule = schedules?.find(s => s.agent_id === swapDialog.sourceAgentId);
      const targetSchedule = schedules?.find(s => s.agent_id === swapDialog.targetAgentId);
      
      if (!sourceSchedule || !targetSchedule) {
        toast.error('Schichten konnten nicht gefunden werden');
        return;
      }
      
      if (swapWholeWeek) {
        // Swap entire week schedules
        const { error: updateError1 } = await supabase
          .from('weekly_schedules')
          .update({
            shift_type: targetSchedule.shift_type,
            shift_start: targetSchedule.shift_start,
            shift_end: targetSchedule.shift_end,
            break_start: targetSchedule.break_start,
            break_end: targetSchedule.break_end,
            day_off: targetSchedule.day_off,
            work_days: targetSchedule.work_days,
            modified_at: new Date().toISOString()
          })
          .eq('id', sourceSchedule.id);
        
        const { error: updateError2 } = await supabase
          .from('weekly_schedules')
          .update({
            shift_type: sourceSchedule.shift_type,
            shift_start: sourceSchedule.shift_start,
            shift_end: sourceSchedule.shift_end,
            break_start: sourceSchedule.break_start,
            break_end: sourceSchedule.break_end,
            day_off: sourceSchedule.day_off,
            work_days: sourceSchedule.work_days,
            modified_at: new Date().toISOString()
          })
          .eq('id', targetSchedule.id);
        
        if (updateError1 || updateError2) throw updateError1 || updateError2;
        
        toast.success(`Schichten für die ganze Woche zwischen ${swapDialog.sourceAgentName} und ${swapDialog.targetAgentName} getauscht`);
      } else {
        // For single day swap, we need to check if this day is a work day for both
        const dayOfWeek = selectedDate.getDay();
        const isoDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek;
        
        // Create temporary day-specific overrides in a separate table or modify work_days
        // Since we don't have a day-specific override table, we'll show a message
        toast.info('Einzeltag-Tausch wird in einer zukünftigen Version implementiert. Bitte nutzen Sie "Ganze Woche".');
      }
      
      fetchSchedules();
    } catch (error) {
      console.error('Error swapping shifts:', error);
      toast.error('Fehler beim Tauschen der Schichten');
    }
  };

  const handleAgentClick = (schedule: AgentSchedule) => {
    console.log('Agent clicked:', schedule);
    
    // Always open modal, even if no work session exists
    setSelectedAgent({
      agent_id: schedule.agent_id,
      agent_name: schedule.agent_name,
      date: format(selectedDate, 'yyyy-MM-dd'),
      start_time: schedule.work_session?.start_time,
      end_time: schedule.work_session?.end_time,
      status: schedule.current_status,
      net_hours: schedule.work_session?.net_hours || 0,
      gross_hours: schedule.work_session?.gross_hours || 0,
      current_pause_start: schedule.work_session?.current_pause_start,
      small_pauses: schedule.work_session?.small_pauses || [],
      large_pauses: schedule.work_session?.large_pauses || []
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'working':
      case 'logged_in':
        return <Badge className="bg-green-500 hover:bg-green-600 text-white text-xs">Produktiv</Badge>;
      case 'paused_small':
      case 'pause_small':
        return <Badge className="bg-yellow-500 hover:bg-yellow-600 text-white text-xs">Kleine Pause</Badge>;
      case 'paused_large':
      case 'pause_large':
        return <Badge className="bg-orange-500 hover:bg-orange-600 text-white text-xs">Große Pause</Badge>;
      case 'krank':
        return <Badge className="bg-red-500 hover:bg-red-600 text-white text-xs">Krank</Badge>;
      case 'frei':
        return <Badge className="bg-blue-500 hover:bg-blue-600 text-white text-xs">Frei</Badge>;
      case 'nicht_geplant':
        return <Badge className="bg-gray-400 hover:bg-gray-500 text-white text-xs">Nicht geplant</Badge>;
      default:
        return <Badge className="bg-gray-500 hover:bg-gray-600 text-white text-xs">Offline</Badge>;
    }
  };

  if (loading) {
    return <LoadingSpinner text="Lade Timeline..." />;
  }

  const draggedSchedule = schedules.find(s => s.agent_id === draggedAgentId);

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Tages-Timeline
            </CardTitle>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("justify-start text-left font-normal")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {format(selectedDate, 'EEEE, dd. MMMM yyyy', { locale: de })}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={(date) => date && setSelectedDate(date)}
                  disabled={isDateDisabled}
                  modifiers={{
                    planned: plannedDates
                  }}
                  modifiersClassNames={{
                    planned: 'bg-primary text-primary-foreground font-bold'
                  }}
                  initialFocus
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>
        </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div className="min-w-[1000px]">
            {/* Header Row */}
            <div className="grid grid-cols-[200px_80px_80px_80px_1fr] gap-2 mb-1 pb-1 border-b-2 bg-muted/50 sticky top-0 z-10">
              <div className="font-semibold p-2 text-xs">Personal</div>
              <div className="font-semibold p-2 text-xs text-center">Beginn</div>
              <div className="font-semibold p-2 text-xs text-center">Ende</div>
              <div className="font-semibold p-2 text-xs text-center">Std</div>
              <div className="relative">
                <div className="flex justify-between px-1">
                  {timeSlots.map((slot, idx) => (
                    <div key={idx} className="text-[10px] font-semibold text-muted-foreground tabular-nums">
                      {slot}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Agent Rows */}
            {schedules.map((schedule, index) => (
              <DraggableAgentRow
                key={schedule.agent_id}
                schedule={schedule}
                index={index}
                timeSlots={timeSlots}
                onAgentClick={handleAgentClick}
                getStatusBadge={getStatusBadge}
                calculatePosition={calculatePosition}
                calculateWidth={calculateWidth}
                SHIFT_COLORS={SHIFT_COLORS}
                SHIFT_LABELS={SHIFT_LABELS}
              />
            ))}

            {schedules.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Keine Agenten für heute gefunden</p>
              </div>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-4 pt-4 border-t">
          <div className="text-sm font-semibold mb-2">Legende:</div>
          <div className="flex flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-4 bg-blue-200 border border-gray-400" />
              <span className="text-xs">Frühschicht</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-4 bg-green-200 border border-gray-400" />
              <span className="text-xs">Mittelschicht</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-4 bg-purple-500/20 border border-purple-500" />
              <span className="text-xs">Spätschicht</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-4 bg-yellow-200 border border-gray-400" />
              <span className="text-xs">Teilzeit</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-4 bg-red-100 border border-gray-400" />
              <span className="text-xs">Krank</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-4 bg-amber-500/20 border border-amber-500" />
              <span className="text-xs">Frei</span>
            </div>
          </div>
        </div>

        <AgentWorkDetailModal 
          isOpen={!!selectedAgent}
          onClose={() => setSelectedAgent(null)}
          details={selectedAgent}
        />

        {swapDialog && (
          <ShiftSwapConfirmDialog
            isOpen={swapDialog.isOpen}
            onClose={() => setSwapDialog(null)}
            agentAName={swapDialog.sourceAgentName}
            agentBName={swapDialog.targetAgentName}
            date={format(selectedDate, 'yyyy-MM-dd')}
            onConfirm={handleSwapConfirm}
          />
        )}
      </CardContent>
      
      <DragOverlay dropAnimation={null}>
        {draggedSchedule ? (
          <div className="bg-background border-2 border-primary shadow-2xl rounded-lg p-4 animate-scale-in">
            <div className="flex items-center gap-3 mb-2">
              <Users className="h-5 w-5 text-primary" />
              <span className="font-bold text-lg">{draggedSchedule.agent_name}</span>
            </div>
            <div className="flex gap-4 text-sm">
              <div className="flex items-center gap-1">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="font-mono">{draggedSchedule.shift_start} - {draggedSchedule.shift_end}</span>
              </div>
              <Badge className={cn(
                "text-white",
                draggedSchedule.shift_type === 'frueh' && "bg-blue-500",
                draggedSchedule.shift_type === 'mittel' && "bg-green-500",
                draggedSchedule.shift_type === 'spaet' && "bg-orange-500",
                draggedSchedule.shift_type.includes('teilzeit') && "bg-yellow-500"
              )}>
                {draggedSchedule.shift_type}
              </Badge>
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </Card>
    </DndContext>
  );
}
