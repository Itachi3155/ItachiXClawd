import { useState, useEffect } from 'react';
import { WeekSelector } from './WeekSelector';
import { AgentMultiSelect } from './AgentMultiSelect';
import { ShiftActionPanel } from './ShiftActionPanel';
import { PlanningPreview } from './PlanningPreview';
import { ShiftChangeConfirmDialog, ExistingShift } from './ShiftChangeConfirmDialog';
import { useQuickPlanning } from '@/hooks/useQuickPlanning';
import { SHIFT_TEMPLATES, ShiftTemplate } from './ShiftTemplateSelector';
import { startOfWeek, format, addDays } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';

interface QuickShiftPlannerProps {
  projectId: string;
}

export function QuickShiftPlanner({ projectId }: QuickShiftPlannerProps) {
  const [selectedWeek, setSelectedWeek] = useState(new Date());
  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [currentAction, setCurrentAction] = useState<'assign' | 'free' | 'override'>('assign');
  const [projectTemplates, setProjectTemplates] = useState<ShiftTemplate[]>([]);
  
  // Confirmation dialog state
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [existingShiftsToChange, setExistingShiftsToChange] = useState<ExistingShift[]>([]);
  const [pendingTemplate, setPendingTemplate] = useState<ShiftTemplate | null>(null);
  const [pendingWorkDays, setPendingWorkDays] = useState<number[]>([]);
  const [pendingOverrideDate, setPendingOverrideDate] = useState<Date | undefined>();

  const {
    agents,
    totalAgents,
    loading,
    saving,
    fetchAgents,
    assignShifts,
    setFreeDays,
    overrideShift,
    checkExistingShifts
  } = useQuickPlanning(projectId);

  const weekStart = startOfWeek(selectedWeek, { weekStartsOn: 1 });
  const weekStartFormatted = format(weekStart, 'yyyy-MM-dd');

  useEffect(() => {
    fetchAgents(weekStartFormatted);
  }, [weekStartFormatted, fetchAgents]);

  useEffect(() => {
    fetchProjectTemplates();
  }, [projectId]);

  const fetchProjectTemplates = async () => {
    try {
      const { data, error } = await supabase
        .from('shift_templates')
        .select('*')
        .eq('project_id', projectId)
        .order('is_default', { ascending: false });
      
      if (error) throw error;
      
      const converted: ShiftTemplate[] = (data || []).flatMap((template: any) => {
        const templateData = template.template_data as any;
        return (templateData.shifts || []).map((shift: any) => ({
          id: `${template.id}-${shift.name}`,
          name: `${template.name} - ${shift.name}`,
          start: shift.start_time,
          end: shift.end_time,
          hours: calculateHours(shift.start_time, shift.end_time),
          color: 'bg-blue-100 text-blue-800 border-blue-300',
          textColor: 'text-blue-900'
        }));
      });
      
      setProjectTemplates(converted);
    } catch (error) {
      console.error('Error loading project templates:', error);
    }
  };

  const calculateHours = (start: string, end: string): number => {
    const [startHour, startMin] = start.split(':').map(Number);
    const [endHour, endMin] = end.split(':').map(Number);
    let hours = endHour - startHour;
    let minutes = endMin - startMin;
    if (minutes < 0) {
      hours -= 1;
      minutes += 60;
    }
    if (hours < 0) hours += 24;
    return Math.round((hours + minutes / 60) * 10) / 10;
  };

  const handleAssignShifts = async (template: ShiftTemplate, workDays: number[]) => {
    setCurrentAction('assign');
    
    // Check for existing shifts
    const existing = await checkExistingShifts(selectedAgents, weekStartFormatted);
    
    if (existing.length > 0) {
      setExistingShiftsToChange(existing);
      setPendingTemplate(template);
      setPendingWorkDays(workDays);
      setPendingOverrideDate(undefined);
      setShowConfirmDialog(true);
    } else {
      assignShifts(selectedAgents, weekStartFormatted, template, workDays);
    }
  };

  const handleSetFreeDays = (days: number[]) => {
    setCurrentAction('free');
    const dates = days.map(day => addDays(weekStart, day === 0 ? 6 : day - 1));
    setFreeDays(selectedAgents, dates);
  };

  const handleOverrideShift = async (date: Date, template: ShiftTemplate) => {
    setCurrentAction('override');
    
    // Check for existing shifts on that date
    const existing = await checkExistingShifts(selectedAgents, weekStartFormatted, date);
    
    if (existing.length > 0) {
      setExistingShiftsToChange(existing);
      setPendingTemplate(template);
      setPendingWorkDays([]);
      setPendingOverrideDate(date);
      setShowConfirmDialog(true);
    } else {
      overrideShift(selectedAgents, date, template);
    }
  };

  const handleConfirmChange = () => {
    if (!pendingTemplate) return;
    
    if (pendingOverrideDate) {
      overrideShift(selectedAgents, pendingOverrideDate, pendingTemplate);
    } else {
      assignShifts(selectedAgents, weekStartFormatted, pendingTemplate, pendingWorkDays);
    }
    
    setShowConfirmDialog(false);
    setExistingShiftsToChange([]);
    setPendingTemplate(null);
    setPendingWorkDays([]);
    setPendingOverrideDate(undefined);
  };

  const selectedAgentDetails = agents.filter(a => selectedAgents.includes(a.id));

  return (
    <div className="space-y-6">
      <WeekSelector
        selectedWeek={selectedWeek}
        onWeekChange={setSelectedWeek}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Agent Selection */}
        <div className="lg:col-span-1">
          <AgentMultiSelect
            agents={agents}
            totalAgents={totalAgents}
            selectedAgents={selectedAgents}
            onSelectionChange={setSelectedAgents}
            loading={loading}
          />
        </div>

        {/* Middle: Actions */}
        <div className="lg:col-span-1">
          <ShiftActionPanel
            templates={[...SHIFT_TEMPLATES, ...projectTemplates]}
            projectId={projectId}
            onAssignShifts={handleAssignShifts}
            onSetFreeDays={handleSetFreeDays}
            onOverrideShift={handleOverrideShift}
            disabled={saving}
            selectedAgentsCount={selectedAgents.length}
          />
        </div>

        {/* Right: Preview */}
        <div className="lg:col-span-1">
          <PlanningPreview
            selectedAgents={selectedAgentDetails}
            action={currentAction}
            details={`Woche: ${format(weekStart, 'dd.MM.yyyy')} - ${format(addDays(weekStart, 6), 'dd.MM.yyyy')}`}
          />
        </div>
      </div>

      {showConfirmDialog && pendingTemplate && (
        <ShiftChangeConfirmDialog
          open={showConfirmDialog}
          onOpenChange={setShowConfirmDialog}
          existingShifts={existingShiftsToChange}
          newTemplate={pendingTemplate}
          newWorkDays={pendingWorkDays.length > 0 ? pendingWorkDays : undefined}
          weekStart={weekStartFormatted}
          overrideDate={pendingOverrideDate}
          onConfirm={handleConfirmChange}
          isLoading={saving}
        />
      )}
    </div>
  );
}
