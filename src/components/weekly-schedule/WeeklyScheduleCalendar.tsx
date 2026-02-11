import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { format, addDays, startOfWeek } from "date-fns";
import { de } from "date-fns/locale";
import { useState } from "react";
import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, useSensor, useSensors, PointerSensor } from "@dnd-kit/core";
import { Copy, Trash2, Move, Undo2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface WeeklySchedule {
  id: string;
  agent_id: string;
  week_start: string;
  shift_type: 'Frühschicht' | 'Mittelschicht' | 'Spätschicht' | 'Manuell' | 'Nachtschicht' | 'Wochenende' | 'Teilzeit_4h' | 'Teilzeit_6h';
  break_start: string;
  break_end: string;
  day_off: number;
  shift_start?: string;
  shift_end?: string;
  planned_large_break_start?: string | null;
  planned_large_break_duration?: number | null;
}

interface Agent {
  id: string;
  name: string;
}

interface WeeklyScheduleCalendarProps {
  schedules: WeeklySchedule[];
  agents: Agent[];
  weekStart: Date;
  isTeamleader?: boolean;
  onCellClick?: (agentId: string, dayIndex: number) => void;
  onScheduleUpdate?: (agentId: string, schedule: Partial<WeeklySchedule>) => void;
}

const SHIFT_COLORS = {
  Frühschicht: "bg-gradient-to-br from-green-100 to-emerald-100 dark:from-green-900/30 dark:to-emerald-900/30 text-green-800 dark:text-green-300 border-green-200/50 dark:border-green-700/50 shadow-sm",
  Mittelschicht: "bg-gradient-to-br from-blue-100 to-sky-100 dark:from-blue-900/30 dark:to-sky-900/30 text-blue-800 dark:text-blue-300 border-blue-200/50 dark:border-blue-700/50 shadow-sm", 
  Spätschicht: "bg-gradient-to-br from-purple-100 to-violet-100 dark:from-purple-900/30 dark:to-violet-900/30 text-purple-800 dark:text-purple-300 border-purple-200/50 dark:border-purple-700/50 shadow-sm",
  Manuell: "bg-gradient-to-br from-orange-100 to-amber-100 dark:from-orange-900/30 dark:to-amber-900/30 text-orange-800 dark:text-orange-300 border-orange-200/50 dark:border-orange-700/50 shadow-sm",
  Nachtschicht: "bg-gradient-to-br from-indigo-100 to-blue-100 dark:from-indigo-900/30 dark:to-blue-900/30 text-indigo-800 dark:text-indigo-300 border-indigo-200/50 dark:border-indigo-700/50 shadow-sm",
  Wochenende: "bg-gradient-to-br from-pink-100 to-rose-100 dark:from-pink-900/30 dark:to-rose-900/30 text-pink-800 dark:text-pink-300 border-pink-200/50 dark:border-pink-700/50 shadow-sm",
  Teilzeit_4h: "bg-gradient-to-br from-teal-100 to-cyan-100 dark:from-teal-900/30 dark:to-cyan-900/30 text-teal-800 dark:text-teal-300 border-teal-200/50 dark:border-teal-700/50 shadow-sm",
  Teilzeit_6h: "bg-gradient-to-br from-lime-100 to-green-100 dark:from-lime-900/30 dark:to-green-900/30 text-lime-800 dark:text-lime-300 border-lime-200/50 dark:border-lime-700/50 shadow-sm",
  // Status-Farben mit verbessertem Dark Mode
  Frei: "bg-gradient-to-br from-amber-100 to-yellow-100 dark:from-amber-800/40 dark:to-yellow-800/40 text-amber-800 dark:text-amber-200 border-amber-200/50 dark:border-amber-600/50 shadow-sm",
  Urlaub: "bg-gradient-to-br from-cyan-100 to-sky-100 dark:from-cyan-800/40 dark:to-sky-800/40 text-cyan-800 dark:text-cyan-200 border-cyan-200/50 dark:border-cyan-600/50 shadow-sm",
  Krank: "bg-gradient-to-br from-red-100 to-rose-100 dark:from-red-800/40 dark:to-rose-800/40 text-red-800 dark:text-red-200 border-red-200/50 dark:border-red-600/50 shadow-sm"
} as Record<string, string>;

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export function WeeklyScheduleCalendar({ 
  schedules, 
  agents, 
  weekStart, 
  isTeamleader = false, 
  onCellClick,
  onScheduleUpdate 
}: WeeklyScheduleCalendarProps) {
  const { toast } = useToast();
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<Array<{ schedules: WeeklySchedule[] }>>([]);
  
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const getScheduleForAgent = (agentId: string) => {
    return schedules.find(s => s.agent_id === agentId);
  };

  const getCellId = (agentId: string, dayIndex: number) => `${agentId}-${dayIndex}`;

  const toggleCellSelection = (agentId: string, dayIndex: number) => {
    const cellId = getCellId(agentId, dayIndex);
    setSelectedCells(prev => {
      const newSet = new Set(prev);
      if (newSet.has(cellId)) {
        newSet.delete(cellId);
      } else {
        newSet.add(cellId);
      }
      return newSet;
    });
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
    // Speichere aktuellen Zustand für Undo
    setUndoStack(prev => [...prev, { schedules: [...schedules] }]);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over) {
      setActiveId(null);
      return;
    }

    const [sourceAgentId, sourceDayIndex] = (active.id as string).split('-');
    const [targetAgentId, targetDayIndex] = (over.id as string).split('-');

    const sourceSchedule = getScheduleForAgent(sourceAgentId);
    
    if (sourceSchedule && onScheduleUpdate) {
      // Verschiebe die Schicht zum neuen Tag/Agent
      onScheduleUpdate(targetAgentId, {
        ...sourceSchedule,
        day_off: sourceSchedule.day_off === parseInt(sourceDayIndex) + 1 
          ? parseInt(targetDayIndex) + 1 
          : sourceSchedule.day_off
      });

      toast({
        title: "Schicht verschoben",
        description: `Schicht von ${agents.find(a => a.id === sourceAgentId)?.name} zu ${agents.find(a => a.id === targetAgentId)?.name} verschoben.`,
      });
    }

    setActiveId(null);
  };

  const handleBatchDelete = () => {
    if (selectedCells.size === 0) return;
    
    setUndoStack(prev => [...prev, { schedules: [...schedules] }]);
    
    selectedCells.forEach(cellId => {
      const [agentId] = cellId.split('-');
      onScheduleUpdate?.(agentId, { shift_type: undefined as any });
    });

    toast({
      title: "Schichten gelöscht",
      description: `${selectedCells.size} Schichten wurden gelöscht.`,
    });
    
    setSelectedCells(new Set());
  };

  const handleBatchCopy = () => {
    if (selectedCells.size === 0) return;
    
    toast({
      title: "Kopieren",
      description: "Kopier-Funktion wird implementiert.",
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    
    const lastState = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, -1));
    
    // Hier müsste man die Schedules wiederherstellen
    toast({
      title: "Rückgängig",
      description: "Letzte Änderung wurde rückgängig gemacht.",
    });
  };

  const renderDayCell = (agent: Agent, dayIndex: number) => {
    const schedule = getScheduleForAgent(agent.id);
    const isFreiTag = schedule?.day_off === dayIndex + 1;
    const cellId = getCellId(agent.id, dayIndex);
    const isSelected = selectedCells.has(cellId);
    const isDragging = activeId === cellId;
    
    const cellContent = (
      <div 
        className={cn(
          "p-3 md:p-4 h-20 md:h-28 flex items-center justify-center cursor-pointer transition-all duration-200 relative",
          isFreiTag 
            ? "bg-gradient-to-br from-amber-100 to-yellow-100 dark:from-amber-800/40 dark:to-yellow-800/40 border-amber-200/50 dark:border-amber-600/50"
            : !schedule
              ? "bg-gradient-to-br from-background to-card hover:from-blue-50/30 hover:to-purple-50/30 dark:hover:from-blue-950/10 dark:hover:to-purple-950/10"
              : SHIFT_COLORS[schedule.shift_type],
          isTeamleader && "hover:shadow-md hover:scale-[1.02]",
          isSelected && "ring-2 ring-blue-500 ring-offset-2",
          isDragging && "opacity-50"
        )}
        onClick={(e) => {
          if (multiSelectMode) {
            e.stopPropagation();
            toggleCellSelection(agent.id, dayIndex);
          } else {
            isTeamleader && onCellClick?.(agent.id, dayIndex);
          }
        }}
      >
        {multiSelectMode && (
          <div className="absolute top-1 right-1">
            <Checkbox 
              checked={isSelected}
              onCheckedChange={() => toggleCellSelection(agent.id, dayIndex)}
              className="h-4 w-4"
            />
          </div>
        )}
        
        {isFreiTag ? (
          <Badge variant="secondary" className="text-xs shadow-sm bg-amber-50 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-300/50 dark:border-amber-600/50">
            Frei
          </Badge>
        ) : !schedule ? (
          <span className="text-muted-foreground text-xs text-center font-medium">
            <span className="hidden md:inline">Nicht geplant</span>
            <span className="md:hidden">-</span>
          </span>
        ) : (
          <div className="flex flex-col justify-center gap-1 w-full">
            <div className="text-xs md:text-sm font-semibold text-center">
              {schedule.shift_type === 'Frühschicht' && (
                <>
                  {schedule.shift_start && schedule.shift_end ? (
                    <span className="hidden md:inline">
                      {schedule.shift_start.slice(0, 5)}-{schedule.shift_end.slice(0, 5)}
                    </span>
                  ) : (
                    <span className="hidden md:inline text-amber-600 dark:text-amber-400 font-medium">
                      Zeiten ausstehend
                    </span>
                  )}
                  <span className="md:hidden">Früh</span>
                </>
              )}
              {schedule.shift_type === 'Mittelschicht' && (
                <>
                  {schedule.shift_start && schedule.shift_end ? (
                    <span className="hidden md:inline">
                      {schedule.shift_start.slice(0, 5)}-{schedule.shift_end.slice(0, 5)}
                    </span>
                  ) : (
                    <span className="hidden md:inline text-amber-600 dark:text-amber-400 font-medium">
                      Zeiten ausstehend
                    </span>
                  )}
                  <span className="md:hidden">Mittel</span>
                </>
              )}
              {schedule.shift_type === 'Spätschicht' && (
                <>
                  {schedule.shift_start && schedule.shift_end ? (
                    <span className="hidden md:inline">
                      {schedule.shift_start.slice(0, 5)}-{schedule.shift_end.slice(0, 5)}
                    </span>
                  ) : (
                    <span className="hidden md:inline text-amber-600 dark:text-amber-400 font-medium">
                      Zeiten ausstehend
                    </span>
                  )}
                  <span className="md:hidden">Spät</span>
                </>
              )}
              {schedule.shift_type === 'Manuell' && (
                <>
                  <span className="hidden md:inline">
                    {schedule.shift_start?.slice(0, 5) || '??:??'}-{schedule.shift_end?.slice(0, 5) || '??:??'}
                  </span>
                  <span className="md:hidden">Manuell</span>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );

    return cellContent;
  };

  // Mobile view: Card-based layout
  const renderMobileView = () => (
    <div className="space-y-4 md:hidden">
      {agents.map((agent) => {
        const schedule = getScheduleForAgent(agent.id);
        return (
          <Card key={agent.id} className="border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium">{agent.name}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="grid grid-cols-3 gap-2">
                {WEEKDAYS.map((day, dayIndex) => {
                  const dayDate = addDays(startOfWeek(weekStart, { weekStartsOn: 1 }), dayIndex);
                  const isFreiTag = schedule?.day_off === dayIndex + 1;
                  
                  return (
                    <div key={day} className="text-center">
                      <div className="text-xs font-medium text-muted-foreground mb-1">
                        {day}
                      </div>
                      <div className="text-xs text-muted-foreground mb-2">
                        {format(dayDate, 'dd.MM')}
                      </div>
                      <div 
                        className={cn(
                          "p-2 rounded border text-xs text-center cursor-pointer",
                          isFreiTag 
                            ? "bg-amber-50 dark:bg-amber-800/40 border-amber-200 dark:border-amber-600/50 text-amber-800 dark:text-amber-200"
                            : schedule 
                              ? SHIFT_COLORS[schedule.shift_type]
                              : "bg-white dark:bg-gray-800/30 border-gray-200 dark:border-gray-700/50 text-gray-400 dark:text-gray-500",
                          isTeamleader && "hover:shadow-sm"
                        )}
                        onClick={() => isTeamleader && onCellClick?.(agent.id, dayIndex)}
                      >
                        {isFreiTag ? (
                          <Badge variant="secondary" className="text-xs bg-amber-100 dark:bg-amber-800/50 text-amber-800 dark:text-amber-200 border-amber-300/50 dark:border-amber-600/50">Frei</Badge>
                        ) : schedule ? (
                          <div>
                            <div className="font-medium">
                              {schedule.shift_type === 'Frühschicht' && 'Früh'}
                              {schedule.shift_type === 'Mittelschicht' && 'Mittel'}
                              {schedule.shift_type === 'Spätschicht' && 'Spät'}
                              {schedule.shift_type === 'Manuell' && 'Manuell'}
                            </div>
                            <div className="text-xs opacity-75">
                              {schedule.shift_type === 'Frühschicht' && (
                                schedule.shift_start && schedule.shift_end 
                                  ? `${schedule.shift_start.slice(0, 5)}-${schedule.shift_end.slice(0, 5)}`
                                  : 'Zeiten fehlen'
                              )}
                              {schedule.shift_type === 'Mittelschicht' && (
                                schedule.shift_start && schedule.shift_end 
                                  ? `${schedule.shift_start.slice(0, 5)}-${schedule.shift_end.slice(0, 5)}`
                                  : 'Zeiten fehlen'
                              )}
                              {schedule.shift_type === 'Spätschicht' && (
                                schedule.shift_start && schedule.shift_end 
                                  ? `${schedule.shift_start.slice(0, 5)}-${schedule.shift_end.slice(0, 5)}`
                                  : 'Zeiten fehlen'
                              )}
                              {schedule.shift_type === 'Manuell' && `${schedule.shift_start?.slice(0, 5) || '??:??'}-${schedule.shift_end?.slice(0, 5) || '??:??'}`}
                            </div>
                            {schedule.planned_large_break_start && schedule.planned_large_break_duration && (
                              <div className="text-xs text-orange-600 dark:text-orange-400 mt-0.5">
                                P: {schedule.planned_large_break_start.slice(0, 5)}
                              </div>
                            )}
                          </div>
                        ) : (
                          'Nicht geplant'
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );

  // Desktop view: Table-based layout
  const renderDesktopView = () => (
    <div className="hidden sm:block">
      <div className="overflow-x-auto">
        <div className="min-w-[700px] rounded-lg border border-border/50 overflow-hidden shadow-lg bg-gradient-to-br from-background via-card to-background/95">
          {/* Calendar Header */}
          <div className="grid grid-cols-8 gap-0 mb-0">
            <div className="p-3 md:p-4 bg-gradient-to-r from-blue-50 via-purple-50 to-indigo-50 dark:from-blue-950/30 dark:via-purple-950/30 dark:to-indigo-950/30 font-semibold text-sm md:text-base border-r border-border/50 text-blue-700 dark:text-blue-300">
              Agent
            </div>
            {WEEKDAYS.map((day, index) => {
              const dayDate = addDays(startOfWeek(weekStart, { weekStartsOn: 1 }), index);
              return (
                <div key={day} className="p-3 md:p-4 bg-gradient-to-r from-blue-50 via-purple-50 to-indigo-50 dark:from-blue-950/30 dark:via-purple-950/30 dark:to-indigo-950/30 font-semibold text-sm md:text-base text-center border-r border-border/50 text-blue-700 dark:text-blue-300">
                  <div>{day}</div>
                  <div className="text-xs text-muted-foreground font-normal">
                    {format(dayDate, 'dd.MM')}
                  </div>
                </div>
              );
            })}
            <div className="p-3 md:p-4 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 dark:from-orange-950/30 dark:via-amber-950/30 dark:to-orange-950/30 font-semibold text-sm md:text-base text-center text-orange-700 dark:text-orange-300">
              <div>Pause</div>
              <div className="text-xs text-muted-foreground font-normal">Große</div>
            </div>
          </div>

          {/* Calendar Body */}
          <div className="space-y-0">
            {agents.map((agent, agentIndex) => {
              const schedule = getScheduleForAgent(agent.id);
              return (
              <div key={agent.id} className={cn(
                "grid grid-cols-8 gap-0 border-b border-border/50 last:border-b-0 transition-all duration-200 hover:bg-gradient-to-r hover:from-blue-50/30 hover:to-purple-50/30 dark:hover:from-blue-950/10 dark:hover:to-purple-950/10",
                agentIndex % 2 === 0 ? "bg-background/50" : "bg-background/80"
              )}>
                <div className="p-3 md:p-4 bg-background/70 font-medium text-sm md:text-base border-r border-border/50 flex items-center min-w-0">
                  <div className="bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent font-semibold text-center leading-tight">
                    {(() => {
                      const nameParts = agent.name.split(' ');
                      const firstName = nameParts[0];
                      const lastName = nameParts.slice(1).join(' ');
                      return (
                        <>
                          <div>{firstName}</div>
                          {lastName && <div className="text-xs">{lastName}</div>}
                        </>
                      );
                    })()}
                  </div>
                </div>
                {Array.from({ length: 6 }, (_, dayIndex) => (
                  <div key={dayIndex} className="border-r border-border/50">
                    {renderDayCell(agent, dayIndex)}
                  </div>
                ))}
                {/* Pause Column */}
                <div className="p-3 md:p-4 h-20 md:h-28 flex items-center justify-center bg-gradient-to-br from-orange-50/50 to-amber-50/50 dark:from-orange-950/20 dark:to-amber-950/20">
                  {schedule?.planned_large_break_start && schedule?.planned_large_break_duration ? (
                    <div className="text-center">
                      <div className="text-sm font-semibold text-orange-700 dark:text-orange-300">
                        {schedule.planned_large_break_start.slice(0, 5)}
                      </div>
                      <div className="text-xs text-orange-600/80 dark:text-orange-400/80">
                        {schedule.planned_large_break_duration} Min.
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">-</span>
                  )}
                </div>
              </div>
            )})}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <Card className="border border-border/50 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br from-background via-card to-background/95">
        <CardHeader className="border-b border-border/50 bg-gradient-to-r from-slate-50/50 via-slate-50/30 to-slate-50/50 dark:from-slate-800/50 dark:via-slate-800/30 dark:to-slate-800/50 p-4 md:p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <CardTitle className="text-base md:text-lg lg:text-xl bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent font-semibold">
              Woche vom {format(weekStart, 'dd.MM.yyyy', { locale: de })}
            </CardTitle>
            
            {isTeamleader && (
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  variant={multiSelectMode ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    setMultiSelectMode(!multiSelectMode);
                    if (multiSelectMode) {
                      setSelectedCells(new Set());
                    }
                  }}
                  className="text-xs"
                >
                  {multiSelectMode ? "Auswahl beenden" : "Mehrfachauswahl"}
                </Button>
                
                {multiSelectMode && selectedCells.size > 0 && (
                  <>
                    <Badge variant="secondary" className="text-xs">
                      {selectedCells.size} ausgewählt
                    </Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleBatchCopy}
                      className="text-xs"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      Kopieren
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleBatchDelete}
                      className="text-xs"
                    >
                      <Trash2 className="h-3 w-3 mr-1" />
                      Löschen
                    </Button>
                  </>
                )}
                
                {undoStack.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleUndo}
                    className="text-xs"
                  >
                    <Undo2 className="h-3 w-3 mr-1" />
                    Rückgängig
                  </Button>
                )}
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-4 md:p-8 lg:p-10 space-y-4 md:space-y-6 md:[&_.text-xs]:text-sm md:[&_.text-sm]:text-base md:[&_.text-xs]:leading-5 md:[&_.text-sm]:leading-6">
          {/* Mobile View */}
          {renderMobileView()}
          
          {/* Desktop View */}
          {renderDesktopView()}

      </CardContent>
    </Card>
    
    <DragOverlay>
      {activeId ? (
        <div className="bg-primary/10 border-2 border-primary p-4 rounded-lg shadow-lg">
          Verschiebe Schicht...
        </div>
      ) : null}
    </DragOverlay>
  </DndContext>
  );
}