import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { format, startOfWeek, addDays, isSameDay } from 'date-fns';
import { de } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Users, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AgentSelectionDialog } from './AgentSelectionDialog';
import { ShiftTemplateSelector, SHIFT_TEMPLATES, ShiftTemplate } from './ShiftTemplateSelector';
import { toast } from 'sonner';
import { Edit, CalendarCog } from 'lucide-react';
import { DayPlanningDialog } from './DayPlanningDialog';

interface ShiftAssignment {
  agent_id: string;
  agent_name: string;
  shift_type: string;
  shift_start: string;
  shift_end: string;
  planned_hours: number;
  day_off: number;
}

interface ShiftPlanningGridProps {
  projectId: string;
}

export function ShiftPlanningGrid({ projectId }: ShiftPlanningGridProps) {
  const [currentWeek, setCurrentWeek] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [assignments, setAssignments] = useState<Map<string, ShiftAssignment[]>>(new Map());
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTemplate, setSelectedTemplate] = useState<ShiftTemplate | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [templates, setTemplates] = useState<ShiftTemplate[]>(SHIFT_TEMPLATES);
  const [dayPlanningDate, setDayPlanningDate] = useState<Date | null>(null);
  const [dayPlanningOpen, setDayPlanningOpen] = useState(false);

  useEffect(() => {
    fetchAssignments();
  }, [projectId, currentWeek]);

  const fetchAssignments = async () => {
    setLoading(true);
    try {
      const weekDays = Array.from({ length: 7 }, (_, i) => addDays(currentWeek, i));
      const weekStart = format(currentWeek, 'yyyy-MM-dd');
      const weekEnd = format(addDays(currentWeek, 6), 'yyyy-MM-dd');

      // Get project agents
      const { data: projectAgents } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner (
            id,
            name
          )
        `)
        .eq('project_id', projectId);

      const agentIds = projectAgents?.map((pa: any) => pa.users.id) || [];

      // Get weekly schedules
      const { data: schedules } = await supabase
        .from('weekly_schedules')
        .select('*')
        .in('agent_id', agentIds)
        .lte('week_start', weekEnd)
        .gte('week_start', weekStart);

      const assignmentMap = new Map<string, ShiftAssignment[]>();

      weekDays.forEach((day) => {
        const dayStr = format(day, 'yyyy-MM-dd');
        const dayOfWeek = day.getDay();
        const dayAssignments: ShiftAssignment[] = [];

        projectAgents?.forEach((pa: any) => {
          const schedule = schedules?.find(
            (s: any) => s.agent_id === pa.users.id && s.week_start <= dayStr
          );

          if (schedule && schedule.work_days?.includes(dayOfWeek) && schedule.day_off !== dayOfWeek) {
            const template = SHIFT_TEMPLATES.find(t => t.id === schedule.shift_type);
            dayAssignments.push({
              agent_id: pa.users.id,
              agent_name: pa.users.name,
              shift_type: schedule.shift_type,
              shift_start: schedule.shift_start || template?.start || '08:00',
              shift_end: schedule.shift_end || template?.end || '16:00',
              planned_hours: template?.hours || 8,
              day_off: schedule.day_off
            });
          }
        });

        assignmentMap.set(dayStr, dayAssignments);
      });

      setAssignments(assignmentMap);
    } catch (error) {
      console.error('Error fetching assignments:', error);
      toast.error('Fehler beim Laden der Schichtplanung');
    } finally {
      setLoading(false);
    }
  };

  const handleShiftClick = (date: string, template: ShiftTemplate) => {
    setSelectedDate(date);
    setSelectedTemplate(template);
    setDialogOpen(true);
  };

  const navigateWeek = (direction: number) => {
    setCurrentWeek(prev => addDays(prev, direction * 7));
  };

  const handleTemplateUpdate = async (updatedTemplate: ShiftTemplate) => {
    // Update local templates
    setTemplates(prev => prev.map(t => t.id === updatedTemplate.id ? updatedTemplate : t));
    
    // Update all existing schedules with this template
    try {
      const { data: schedulesToUpdate } = await supabase
        .from('weekly_schedules')
        .select('id')
        .eq('shift_type', updatedTemplate.id);

      if (schedulesToUpdate && schedulesToUpdate.length > 0) {
        await supabase
          .from('weekly_schedules')
          .update({
            shift_start: updatedTemplate.start,
            shift_end: updatedTemplate.end
          })
          .eq('shift_type', updatedTemplate.id);

        toast.success(`${schedulesToUpdate.length} Schichten mit neuen Zeiten aktualisiert`);
        fetchAssignments();
      } else {
        toast.success('Schichtvorlage aktualisiert');
      }
    } catch (error) {
      console.error('Error updating schedules:', error);
      toast.error('Fehler beim Aktualisieren der Schichten');
    }
  };

  const getShiftTemplate = (shiftType: string): ShiftTemplate | undefined => {
    return templates.find(t => t.id === shiftType);
  };

  const handleDayClick = (day: Date) => {
    setDayPlanningDate(day);
    setDayPlanningOpen(true);
  };

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(currentWeek, i));
  const isCurrentWeek = weekDays.some(day => isSameDay(day, new Date()));

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5" />
              Wochenplanung
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => navigateWeek(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="text-sm font-semibold min-w-[200px] text-center">
                KW {format(currentWeek, 'w', { locale: de })} - {format(currentWeek, 'dd.MM')} bis {format(addDays(currentWeek, 6), 'dd.MM.yyyy')}
              </div>
              <Button variant="outline" size="sm" onClick={() => navigateWeek(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Shift Templates Selector */}
          <div className="mb-6">
            <h3 className="text-sm font-semibold mb-3">1. Schichtvorlage auswählen (klicke auf <Edit className="h-3 w-3 inline mx-1" /> um Zeiten anzupassen):</h3>
            <ShiftTemplateSelector
              onSelect={(template) => setSelectedTemplate(template)}
              selectedTemplate={selectedTemplate?.id}
              templates={templates}
              onTemplateUpdate={handleTemplateUpdate}
            />
          </div>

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

          {/* Excel-like Grid */}
          <div className="overflow-x-auto">
            <div className="min-w-[1000px]">
              {/* Header */}
              <div className="grid grid-cols-8 gap-2 mb-2 pb-2 border-b-2">
                <div className="font-semibold text-sm p-2">Personal</div>
                {weekDays.map((day, index) => (
                  <button
                    key={index}
                    onClick={() => handleDayClick(day)}
                    className={`font-semibold text-sm p-2 text-center rounded-t-lg transition-colors hover:bg-primary/10 ${
                      isSameDay(day, new Date()) ? 'bg-primary/10 text-primary' : ''
                    }`}
                    title="Klicken für Tagesplanung"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>{format(day, 'EEE', { locale: de })}</span>
                      <CalendarCog className="h-3 w-3 opacity-50" />
                    </div>
                    <div className="text-xs font-normal">{format(day, 'dd.MM')}</div>
                  </button>
                ))}
              </div>

              {/* Day cells for shift template */}
              {selectedTemplate && (
                <div className="grid grid-cols-8 gap-2 mb-4 pb-4 border-b">
                  <div className="p-2 flex items-center gap-2 bg-muted/50 rounded-lg">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-semibold">{selectedTemplate.name}</span>
                  </div>
                  {weekDays.map((day, index) => {
                    const dayStr = format(day, 'yyyy-MM-dd');
                    const dayAssignments = assignments.get(dayStr)?.filter(
                      a => a.shift_type === selectedTemplate.id
                    ) || [];

                    return (
                      <button
                        key={index}
                        onClick={() => handleShiftClick(dayStr, selectedTemplate)}
                        className={`p-2 rounded-lg border-2 transition-all min-h-[80px] ${selectedTemplate.bgColor} ${
                          isSameDay(day, new Date()) ? 'ring-2 ring-primary' : ''
                        }`}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <Badge variant="secondary" className="text-xs">
                            {dayAssignments.length} <Users className="h-3 w-3 ml-1 inline" />
                          </Badge>
                          {dayAssignments.length > 0 && (
                            <div className="text-xs text-left w-full space-y-0.5 mt-1">
                              {dayAssignments.slice(0, 2).map((assignment) => (
                                <div key={assignment.agent_id} className="truncate font-medium">
                                  {assignment.agent_name}
                                </div>
                              ))}
                              {dayAssignments.length > 2 && (
                                <div className="text-muted-foreground">
                                  +{dayAssignments.length - 2} mehr
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* All assignments grouped by shift type */}
              {loading ? (
                <div className="text-center py-8 text-muted-foreground">
                  Lade Schichtplan...
                </div>
              ) : (
                templates.filter(template =>
                  Array.from(assignments.values()).some(dayAssigns => 
                    dayAssigns.some(a => a.shift_type === template.id)
                  )
                ).map((template) => (
                  <div key={template.id} className="grid grid-cols-8 gap-2 mb-2 border-b pb-2">
                    <div className={`p-2 rounded-lg ${template.bgColor} flex flex-col justify-center`}>
                      <div className={`font-semibold text-sm ${template.color}`}>
                        {template.name}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {template.start} - {template.end}
                      </div>
                    </div>
                    {weekDays.map((day, index) => {
                      const dayStr = format(day, 'yyyy-MM-dd');
                      const dayAssignments = assignments.get(dayStr)?.filter(
                        a => a.shift_type === template.id
                      ) || [];

                      return (
                        <div
                          key={index}
                          className={`p-2 min-h-[60px] rounded-lg border ${
                            dayAssignments.length > 0 ? template.bgColor.replace('hover:', '') : 'bg-muted/20 border-muted'
                          } ${isSameDay(day, new Date()) ? 'ring-1 ring-primary/50' : ''}`}
                        >
                          {dayAssignments.length > 0 ? (
                            <div className="text-xs space-y-1">
                              {dayAssignments.map((assignment) => (
                                <div
                                  key={assignment.agent_id}
                                  className="font-medium truncate"
                                >
                                  • {assignment.agent_name}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-xs text-muted-foreground text-center pt-2">-</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))
              )}

              {!loading && Array.from(assignments.values()).every(dayAssigns => dayAssigns.length === 0) && (
                <div className="text-center py-12 text-muted-foreground">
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

      {selectedDate && selectedTemplate && (
        <AgentSelectionDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          projectId={projectId}
          date={selectedDate}
          shiftTemplate={selectedTemplate}
          onSave={fetchAssignments}
        />
      )}

      {dayPlanningDate && (
        <DayPlanningDialog
          open={dayPlanningOpen}
          onOpenChange={setDayPlanningOpen}
          projectId={projectId}
          date={dayPlanningDate}
          onSave={fetchAssignments}
        />
      )}
    </>
  );
}
