import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { format, startOfWeek, addDays, isSameDay } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { de } from 'date-fns/locale';
import { Users, CalendarCog, ArrowRightLeft } from 'lucide-react';
import { toPng } from 'html-to-image';
import { AgentSelectionDialog } from './AgentSelectionDialog';
import { SHIFT_TEMPLATES, ShiftTemplate } from './ShiftTemplateSelector';
import { SHIFT_COLORS } from '@/lib/constants/shiftColors';
import { DayPlanningDialog } from './DayPlanningDialog';
import { ShiftPlanningFilters, FilterOptions } from './ShiftPlanningFilters';
import { useShiftPlanning } from '@/hooks/useShiftPlanning';
import { useShiftPlanningDraft } from '@/hooks/useShiftPlanningDraft';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BulkShiftAssignment } from './BulkShiftAssignment';
import { AutoFillDialog } from './AutoFillDialog';
import { AgentScheduleModal } from './AgentScheduleModal';
import { ShiftPlanningHeader } from './ShiftPlanningHeader';
import { ShiftPlanningToolbar } from './ShiftPlanningToolbar';
import { DraggableShiftCell, DroppableCell, DraggableFreeDay } from './ShiftCell';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ShiftSwapConfirmDialog } from '@/components/wmf/ShiftSwapConfirmDialog';
import { toast } from 'sonner';
import { DragItem, DropTarget, ShiftPlanningProps } from './types';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
} from '@dnd-kit/core';

export function ShiftPlanningGridEnhanced({ projectId }: ShiftPlanningProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [currentWeek, setCurrentWeek] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTemplate, setSelectedTemplate] = useState<ShiftTemplate | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [templates, setTemplates] = useState<ShiftTemplate[]>(SHIFT_TEMPLATES);
  const [dayPlanningDate, setDayPlanningDate] = useState<Date | null>(null);
  const [dayPlanningOpen, setDayPlanningOpen] = useState(false);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [autoFillOpen, setAutoFillOpen] = useState(false);
  const [agentScheduleModal, setAgentScheduleModal] = useState<{
    open: boolean;
    agentName: string;
    schedule: any;
  }>({ open: false, agentName: '', schedule: null });
  
  const [filters, setFilters] = useState<FilterOptions>({
    searchTerm: '',
    shiftType: 'all',
    availability: 'all',
    viewMode: 'standard',
  });

  const [dragEnabled, setDragEnabled] = useState(false);
  const [activeShift, setActiveShift] = useState<DragItem | null>(null);
  const [pendingSwap, setPendingSwap] = useState<{
    source: DragItem;
    target: DropTarget;
  } | null>(null);
  const [swapDialogOpen, setSwapDialogOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const { assignments, agents, weekDays, isLoading, invalidate, updateTemplate, swapShift, swapWeek, isSwapping } = useShiftPlanning(
    projectId,
    currentWeek
  );

  // Draft-Hook fuer lokale Aenderungen vor dem Speichern
  const {
    hasUnsavedChanges,
    pendingChangesCount,
    addChange,
    clearChanges,
    saveAllChanges,
    isSaving,
  } = useShiftPlanningDraft(projectId, currentWeek, invalidate);

  const handleExportPlan = useCallback(async () => {
    if (!gridRef.current) return;
    
    try {
      const isDarkMode = document.documentElement.classList.contains('dark');
      
      const dataUrl = await toPng(gridRef.current, {
        cacheBust: true,
        backgroundColor: isDarkMode ? '#1f2937' : '#ffffff',
        pixelRatio: 2,
      });
      
      const link = document.createElement('a');
      link.download = `Schichtplan-KW${format(currentWeek, 'w', { locale: de })}-${format(currentWeek, 'yyyy')}.png`;
      link.href = dataUrl;
      link.click();
      
      toast.success('Schichtplan erfolgreich exportiert');
    } catch (error) {
      console.error('Export fehlgeschlagen:', error);
      toast.error('Export fehlgeschlagen');
    }
  }, [currentWeek]);

  // Load saved shift templates from database
  useEffect(() => {
    const loadProjectTemplates = async () => {
      const { data: savedTemplates } = await supabase
        .from('shift_templates')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (savedTemplates && savedTemplates.length > 0) {
        // Take the first (or default) template
        const template = savedTemplates[0];
        const shifts = (template.template_data as any).shifts || [];
        
        // Convert to UI format
        const uiTemplates: ShiftTemplate[] = shifts.map((shift: any) => ({
          id: shift.name,
          name: shift.name,
          start: shift.start_time,
          end: shift.end_time,
          hours: calculateHours(shift.start_time, shift.end_time),
          color: getColorForShift(shift.name),
          bgColor: getBgColorForShift(shift.name)
        }));
        
        setTemplates(uiTemplates);
      }
      // Fallback: SHIFT_TEMPLATES stays if no saved templates
    };
    
    loadProjectTemplates();
  }, [projectId]);

  // Helper: Calculate hours from start and end time
  const calculateHours = (start: string, end: string): number => {
    const [startHour, startMin] = start.split(':').map(Number);
    const [endHour, endMin] = end.split(':').map(Number);
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;
    return Number(((endMinutes - startMinutes) / 60).toFixed(1));
  };

  // Helper: Get color based on shift name from central SHIFT_COLORS
  const getColorForShift = (shiftName: string): string => {
    // Normalize name (e.g. "Teilzeit 4h" -> "Teilzeit_4h")
    const normalizedName = shiftName.replace(/\s+/g, '_');
    
    // 1. Direkter Match
    let colorClass = SHIFT_COLORS[normalizedName as keyof typeof SHIFT_COLORS];
    
    // 2. Fallback: Basis-Schichttyp (z.B. "Frühschicht 2" -> "Frühschicht")
    if (!colorClass) {
      const baseName = shiftName.split(/\s+/)[0];
      colorClass = SHIFT_COLORS[baseName as keyof typeof SHIFT_COLORS];
    }
    
    // 3. Fallback: Samstags-Varianten
    if (!colorClass && shiftName.toLowerCase().includes('samstag')) {
      if (shiftName.toLowerCase().includes('früh')) {
        colorClass = SHIFT_COLORS.Wochenende_Früh;
      } else if (shiftName.toLowerCase().includes('spät')) {
        colorClass = SHIFT_COLORS.Wochenende_Spät;
      }
    }
    
    if (!colorClass) {
      return 'text-gray-600 dark:text-gray-400';
    }
    
    // Extract text colors (inkl. dark: Variante)
    const textColors = colorClass.match(/(dark:)?text-\w+-\d+/g);
    return textColors ? textColors.join(' ') : 'text-gray-600 dark:text-gray-400';
  };

  const getBgColorForShift = (shiftName: string): string => {
    const normalizedName = shiftName.replace(/\s+/g, '_');
    
    // 1. Direkter Match
    let colorClass = SHIFT_COLORS[normalizedName as keyof typeof SHIFT_COLORS];
    
    // 2. Fallback: Basis-Schichttyp
    if (!colorClass) {
      const baseName = shiftName.split(/\s+/)[0];
      colorClass = SHIFT_COLORS[baseName as keyof typeof SHIFT_COLORS];
    }
    
    // 3. Fallback: Samstags-Varianten
    if (!colorClass && shiftName.toLowerCase().includes('samstag')) {
      if (shiftName.toLowerCase().includes('früh')) {
        colorClass = SHIFT_COLORS.Wochenende_Früh;
      } else if (shiftName.toLowerCase().includes('spät')) {
        colorClass = SHIFT_COLORS.Wochenende_Spät;
      }
    }
    
    if (!colorClass) {
      return 'bg-gray-50 dark:bg-gray-800';
    }
    
    // Extract BG color
    const bgColorMatch = colorClass.match(/bg-(\w+)-\d+/);
    return bgColorMatch ? `bg-${bgColorMatch[1]}-50 dark:bg-${bgColorMatch[1]}-900/20` : 'bg-gray-50 dark:bg-gray-800';
  };

  // Filter agents based on filters
  const filteredAgents = useMemo(() => {
    return agents.filter((agent) => {
      // Search filter
      if (filters.searchTerm && !agent.name.toLowerCase().includes(filters.searchTerm.toLowerCase())) {
        return false;
      }

      // Availability filter
      if (filters.availability === 'assigned' && !agent.hasShiftsThisWeek) {
        return false;
      }
      if (filters.availability === 'unassigned' && agent.hasShiftsThisWeek) {
        return false;
      }

      // Shift type filter
      if (filters.shiftType !== 'all') {
        const hasShiftType = Array.from(agent.schedules.values()).some(
          (schedule) => schedule?.shift_type === filters.shiftType
        );
        if (!hasShiftType) return false;
      }

      return true;
    });
  }, [agents, filters]);

  // Filter shift types that have assignments
  const shiftTypesWithAssignments = useMemo(() => {
    return templates.filter(template =>
      Array.from(assignments.values()).some(dayAssigns => 
        dayAssigns.some(a => a.shift_type === template.id)
      )
    );
  }, [templates, assignments]);

  const handleShiftClick = (date: string, template: ShiftTemplate) => {
    setSelectedDate(date);
    setSelectedTemplate(template);
    setDialogOpen(true);
  };

  const navigateWeek = (direction: number) => {
    setCurrentWeek(prev => addDays(prev, direction * 7));
  };

  const handleTemplateUpdate = async (updatedTemplate: ShiftTemplate) => {
    setTemplates(prev => prev.map(t => t.id === updatedTemplate.id ? updatedTemplate : t));
    updateTemplate({
      templateId: updatedTemplate.id,
      start: updatedTemplate.start,
      end: updatedTemplate.end,
    });
  };

  const handleDayClick = (day: Date) => {
    setDayPlanningDate(day);
    setDayPlanningOpen(true);
  };

  const handleRepeatLastWeek = async () => {
    const lastWeekStart = addDays(currentWeek, -7);
    const toast = (await import('sonner')).toast;
    
    try {
      const { data: lastWeekSchedules } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('week_start', format(lastWeekStart, 'yyyy-MM-dd'));

      if (!lastWeekSchedules || lastWeekSchedules.length === 0) {
        toast.error('Keine Schichten in der letzten Woche gefunden');
        return;
      }

      const newSchedules = lastWeekSchedules.map((schedule: any) => ({
        ...schedule,
        id: undefined,
        week_start: format(currentWeek, 'yyyy-MM-dd'),
        created_at: undefined,
        modified_at: undefined,
      }));

      const { error } = await supabase
        .from('weekly_schedules')
        .upsert(newSchedules, { onConflict: 'agent_id,week_start' });

      if (error) throw error;

      toast.success(`${newSchedules.length} Schichten von letzter Woche kopiert`);
      invalidate();
    } catch (error) {
      console.error('Error repeating last week:', error);
      toast.error('Fehler beim Kopieren der letzten Woche');
    }
  };

  const isCurrentWeek = weekDays.some(day => isSameDay(day, new Date()));

  const validateShiftSwap = (
    source: DragItem,
    target: DropTarget
  ): { valid: boolean; message?: string } => {
    // Tausch ist immer erlaubt - die Logik in swapShiftMutation
    // behandelt alle Szenarien inklusive freier Tage
    return { valid: true };
  };

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const dragData = active.data.current as DragItem;
    setActiveShift(dragData);
    document.body.style.cursor = 'grabbing';
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    document.body.style.cursor = 'default';

    if (!over || !activeShift) {
      setActiveShift(null);
      return;
    }

    const dropData = over.data.current as DropTarget;

    if (
      activeShift.agentId === dropData.agentId &&
      activeShift.date === dropData.date
    ) {
      setActiveShift(null);
      return;
    }

    const validation = validateShiftSwap(activeShift, dropData);
    if (!validation.valid) {
      toast.error(validation.message);
      setActiveShift(null);
      return;
    }

    // Zeige Bestätigungsdialog
    setPendingSwap({
      source: activeShift,
      target: dropData
    });
    setSwapDialogOpen(true);
    setActiveShift(null);
  };

  const handleSwapConfirm = (swapWholeWeek: boolean) => {
    if (!pendingSwap) return;

    if (swapWholeWeek) {
      // Ganze Woche tauschen - das speichert weiterhin direkt,
      // da es komplexer ist und selten verwendet wird
      swapWeek({
        sourceAgentId: pendingSwap.source.agentId,
        targetAgentId: pendingSwap.target.agentId,
        weekStart: format(currentWeek, 'yyyy-MM-dd')
      });
    } else {
      // Nur diesen Tag tauschen - jetzt als Draft speichern
      const sourceSchedule = pendingSwap.source.schedule;
      const targetSchedule = pendingSwap.target.currentSchedule;
      
      // Füge beide Änderungen zum Draft hinzu
      addChange({
        agentId: pendingSwap.source.agentId,
        agentName: pendingSwap.source.agentName,
        date: pendingSwap.source.date,
        oldShift: sourceSchedule,
        newShift: targetSchedule ? {
          shift_type: targetSchedule.shift_type,
          shift_start: targetSchedule.shift_start,
          shift_end: targetSchedule.shift_end,
        } : null,
        type: 'swap'
      });
      
      addChange({
        agentId: pendingSwap.target.agentId,
        agentName: targetSchedule?.agent_name || 'Agent',
        date: pendingSwap.target.date,
        oldShift: targetSchedule,
        newShift: sourceSchedule ? {
          shift_type: sourceSchedule.shift_type,
          shift_start: sourceSchedule.shift_start,
          shift_end: sourceSchedule.shift_end,
        } : null,
        type: 'swap'
      });
      
      toast.info('Änderung vorgemerkt - klicke "Alle speichern" um zu übernehmen');
    }

    setPendingSwap(null);
  };

  const handleDragCancel = () => {
    setActiveShift(null);
    document.body.style.cursor = 'default';
  };

  // Get cell content based on view mode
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
    <>
      {isSwapping && (
        <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50">
          <div className="bg-background p-4 rounded-lg shadow-lg">
            <div className="flex items-center gap-3">
              <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full" />
              <span>Tausche Schichten...</span>
            </div>
          </div>
        </div>
      )}
      
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <Card>
        <CardHeader>
          <ShiftPlanningHeader
            currentWeek={currentWeek}
            dragEnabled={dragEnabled}
            selectedTemplate={selectedTemplate}
            onNavigateWeek={navigateWeek}
            onDragEnabledChange={setDragEnabled}
            onRepeatLastWeek={handleRepeatLastWeek}
            onBulkAssignOpen={() => setBulkAssignOpen(true)}
            onAutoFillOpen={() => setAutoFillOpen(true)}
            onExport={handleExportPlan}
            hasUnsavedChanges={hasUnsavedChanges}
            pendingChangesCount={pendingChangesCount}
            onSaveChanges={saveAllChanges}
            onDiscardChanges={clearChanges}
            isSaving={isSaving}
          />
        </CardHeader>
        <CardContent>
          {dragEnabled && (
            <Alert className="mb-4 bg-primary/5 border-primary/20">
              <ArrowRightLeft className="h-4 w-4" />
              <AlertTitle>Drag & Drop aktiviert</AlertTitle>
              <AlertDescription>
                Ziehe Schichten zwischen Agenten und Tagen, um sie zu tauschen. 
                Schalte den Drag-Modus aus, um Schichten zu bearbeiten.
              </AlertDescription>
            </Alert>
          )}
          
          {/* Filters */}
          <ShiftPlanningFilters
            filters={filters}
            onFiltersChange={setFilters}
            templates={templates}
            totalAgents={agents.length}
            filteredAgents={filteredAgents.length}
          />

          <ShiftPlanningToolbar
            projectId={projectId}
            currentSchedules={Array.from(assignments.values()).flat()}
            templates={templates}
            selectedTemplate={selectedTemplate}
            onTemplateSelect={setSelectedTemplate}
            onTemplateUpdate={handleTemplateUpdate}
          />

          {selectedTemplate && (
            <div className="mb-4 p-3 bg-primary/5 border-2 border-primary/20 rounded-lg">
              <div className="text-sm font-semibold text-primary mb-1">
                2. Klicke auf einen Tag, um Agenten zur {selectedTemplate.name} hinzuzufügen
              </div>
              <div className="text-xs text-muted-foreground">
                {selectedTemplate.start} - {selectedTemplate.end} ({selectedTemplate.hours}h)
              </div>
            </div>
          )}

          {/* Agent-Day Matrix Grid */}
          <div className="overflow-x-auto border rounded-lg bg-background">
            <div ref={gridRef} className="min-w-[1200px] bg-background">
              {isLoading ? (
                <div className="py-8">
                  <LoadingSpinner size="lg" text="Lade Schichtplan..." />
                </div>
              ) : (
                <table className="w-full border-collapse">
                  <thead className="bg-muted/30 sticky top-0 z-10">
                    <tr>
                      <th className="border p-3 text-left font-semibold text-sm min-w-[180px]">
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          Agent
                        </div>
                      </th>
                      {weekDays.map((day, index) => (
                        <th 
                          key={index}
                          className={`border p-3 text-center font-semibold text-sm min-w-[140px] ${
                            isSameDay(day, new Date()) ? 'bg-primary/10 text-primary' : ''
                          }`}
                        >
                          <button
                            onClick={() => handleDayClick(day)}
                            className="w-full hover:opacity-80 transition-opacity"
                            title="Klicken für Tagesplanung"
                          >
                            <div className="flex items-center justify-center gap-1">
                              <span>{format(day, 'EEE', { locale: de })}</span>
                              <CalendarCog className="h-3 w-3 opacity-50" />
                            </div>
                            <div className="text-xs font-normal mt-0.5">{format(day, 'dd.MM')}</div>
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAgents.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-12 text-muted-foreground">
                          <Users className="h-12 w-12 mx-auto mb-3 opacity-20" />
                          <div className="font-semibold mb-1">Keine Agenten gefunden</div>
                          <div className="text-sm">
                            Passe die Filter an oder füge Agenten zum Projekt hinzu
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredAgents.map((agent) => (
                        <tr key={agent.id} className="hover:bg-muted/30 transition-colors">
                          <td className="border p-3 font-medium text-sm bg-muted/10">
                            <button
                              onClick={() => {
                                const firstSchedule = Array.from(agent.schedules.values())[0];
                                setAgentScheduleModal({
                                  open: true,
                                  agentName: agent.name,
                                  schedule: firstSchedule || null,
                                });
                              }}
                              className="hover:text-primary transition-colors text-left w-full"
                              title={`Klicken für Details: ${agent.name}`}
                            >
                              {agent.name}
                            </button>
                          </td>
                          {weekDays.map((day, dayIndex) => {
                            const dayStr = format(day, 'yyyy-MM-dd');
                            const schedule = agent.schedules.get(dayStr);
                            const template = schedule ? templates.find(t => t.id === schedule.shift_type) : null;
                            const dayOfWeek = day.getDay() === 0 ? 7 : day.getDay();
                            const isDayOff = schedule && schedule.day_off === dayOfWeek;

                            return (
                              <DroppableCell
                                key={dayIndex}
                                agent={agent}
                                day={day}
                                schedule={schedule}
                                isDragEnabled={dragEnabled}
                              >
                                {isDayOff ? (
                                  <DraggableFreeDay
                                    agent={agent}
                                    day={day}
                                    schedule={schedule}
                                    isDragEnabled={dragEnabled}
                                  />
                                 ) : schedule && template ? (
                                   <DraggableShiftCell
                                     agent={agent}
                                     day={day}
                                     schedule={schedule}
                                     template={template}
                                     isDragEnabled={dragEnabled}
                                     onShiftClick={handleShiftClick}
                                   />
                                 ) : (
                                  <DraggableFreeDay
                                    agent={agent}
                                    day={day}
                                    schedule={null}
                                    isDragEnabled={dragEnabled}
                                  />
                                )}
                              </DroppableCell>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {!isLoading && filteredAgents.length > 0 && Array.from(assignments.values()).every(dayAssigns => dayAssigns.length === 0) && (
                <div className="text-center py-12 text-muted-foreground border-t">
                  <Users className="h-12 w-12 mx-auto mb-3 opacity-20" />
                  <div className="font-semibold mb-1">Noch keine Schichten geplant</div>
                  <div className="text-sm">
                    Wähle eine Schichtvorlage und klicke auf einen Tag, um Agenten zuzuweisen
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <DragOverlay>
        {activeShift && activeShift.schedule ? (
          <div className="bg-primary text-primary-foreground px-3 py-2 rounded shadow-lg">
            <div className="font-bold text-sm">{activeShift.agentName}</div>
            <div className="text-xs opacity-90">
              {activeShift.schedule.shift_start} - {activeShift.schedule.shift_end}
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>

      {selectedDate && selectedTemplate && (
        <AgentSelectionDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          projectId={projectId}
          date={selectedDate}
          shiftTemplate={selectedTemplate}
          onSave={invalidate}
        />
      )}

      {dayPlanningDate && (
        <DayPlanningDialog
          open={dayPlanningOpen}
          onOpenChange={setDayPlanningOpen}
          projectId={projectId}
          date={dayPlanningDate}
          onSave={invalidate}
        />
      )}

      {selectedTemplate && (
        <BulkShiftAssignment
          open={bulkAssignOpen}
          onOpenChange={setBulkAssignOpen}
          projectId={projectId}
          dates={weekDays}
          shiftTemplate={selectedTemplate}
          onSave={invalidate}
        />
      )}

      <AutoFillDialog
        open={autoFillOpen}
        onOpenChange={setAutoFillOpen}
        projectId={projectId}
        weekStart={currentWeek}
        onComplete={invalidate}
      />

      <AgentScheduleModal
        open={agentScheduleModal.open}
        onOpenChange={(open) => setAgentScheduleModal({ ...agentScheduleModal, open })}
        agentName={agentScheduleModal.agentName}
        schedule={agentScheduleModal.schedule}
      />

      {pendingSwap && (
        <ShiftSwapConfirmDialog
          isOpen={swapDialogOpen}
          onClose={() => {
            setSwapDialogOpen(false);
            setPendingSwap(null);
          }}
          agentAName={agents.find(a => a.id === pendingSwap.source.agentId)?.name || ''}
          agentBName={agents.find(a => a.id === pendingSwap.target.agentId)?.name || ''}
          date={pendingSwap.source.date}
          onConfirm={handleSwapConfirm}
        />
      )}
    </>
  );
}
