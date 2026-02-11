import { ShiftTemplateManager } from '../weekly-schedule/ShiftTemplateManager';
import { ShiftTemplateSelector, ShiftTemplate } from './ShiftTemplateSelector';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock } from 'lucide-react';

interface ShiftPlanningToolbarProps {
  projectId: string;
  currentSchedules: any[];
  templates: ShiftTemplate[];
  selectedTemplate: ShiftTemplate | null;
  onTemplateSelect: (template: ShiftTemplate) => void;
  onTemplateUpdate: (template: ShiftTemplate) => void;
}

export function ShiftPlanningToolbar({
  projectId,
  currentSchedules,
  templates,
  selectedTemplate,
  onTemplateSelect,
  onTemplateUpdate
}: ShiftPlanningToolbarProps) {
  return (
    <div className="space-y-6">
      {/* Shift Templates Manager */}
      <ShiftTemplateManager projectId={projectId} currentSchedules={currentSchedules} />

      {/* Shift Templates Selector */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-5 w-5" />
            Schichtvorlage wählen
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ShiftTemplateSelector 
            onSelect={onTemplateSelect} 
            selectedTemplate={selectedTemplate?.id} 
            templates={templates} 
            onTemplateUpdate={onTemplateUpdate}
            className="border-0 p-0 bg-transparent"
          />
        </CardContent>
      </Card>
    </div>
  );
}
