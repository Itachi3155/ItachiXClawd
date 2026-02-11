import { Button } from '@/components/ui/button';
import { format, addDays } from 'date-fns';
import { de } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Copy, Users as UsersIcon, Sparkles, GripVertical, Download, Save, X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

interface ShiftPlanningHeaderProps {
  currentWeek: Date;
  dragEnabled: boolean;
  selectedTemplate: any;
  onNavigateWeek: (direction: number) => void;
  onDragEnabledChange: (enabled: boolean) => void;
  onRepeatLastWeek: () => void;
  onBulkAssignOpen: () => void;
  onAutoFillOpen: () => void;
  onExport: () => void;
  hasUnsavedChanges?: boolean;
  pendingChangesCount?: number;
  onSaveChanges?: () => void;
  onDiscardChanges?: () => void;
  isSaving?: boolean;
}

export function ShiftPlanningHeader({
  currentWeek,
  dragEnabled,
  selectedTemplate,
  onNavigateWeek,
  onDragEnabledChange,
  onRepeatLastWeek,
  onBulkAssignOpen,
  onAutoFillOpen,
  onExport,
  hasUnsavedChanges = false,
  pendingChangesCount = 0,
  onSaveChanges,
  onDiscardChanges,
  isSaving = false,
}: ShiftPlanningHeaderProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-5 w-5" />
          <h2 className="text-lg font-semibold">Wochenplanung</h2>
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onNavigateWeek(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-sm font-semibold min-w-[200px] text-center">
            KW {format(currentWeek, 'w', { locale: de })} - {format(currentWeek, 'dd.MM')} bis {format(addDays(currentWeek, 6), 'dd.MM.yyyy')}
          </div>
          <Button variant="outline" size="sm" onClick={() => onNavigateWeek(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        
        <div className="flex items-center gap-2 ml-auto">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/50 rounded-lg border border-muted">
            <GripVertical className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Drag-Modus</span>
            <Switch
              checked={dragEnabled}
              onCheckedChange={onDragEnabledChange}
            />
          </div>
          <Button
            variant="outline" 
            size="sm"
            onClick={onRepeatLastWeek}
            title="Letzte Woche wiederholen"
          >
            <Copy className="h-4 w-4 mr-2" />
            Letzte Woche
          </Button>
          <Button 
            variant="outline" 
            size="sm"
            onClick={onBulkAssignOpen}
            disabled={!selectedTemplate}
            title="Mehrere Agenten gleichzeitig zuweisen"
          >
            <UsersIcon className="h-4 w-4 mr-2" />
            Bulk-Zuweisung
          </Button>
          <Button 
            variant="default" 
            size="sm"
            onClick={onAutoFillOpen}
            className="bg-gradient-to-r from-primary to-primary/80"
          >
            <Sparkles className="h-4 w-4 mr-2" />
            Auto-Fill
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onExport}
            title="Schichtplan als Bild herunterladen"
          >
            <Download className="h-4 w-4 mr-2" />
            Exportieren
          </Button>
        </div>
      </div>
      
      {/* Speichern-Leiste bei ungespeicherten Änderungen */}
      {hasUnsavedChanges && (
        <div className="flex items-center justify-between p-3 bg-warning/10 border border-warning/30 rounded-lg">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="bg-warning/20 text-warning-foreground">
              {pendingChangesCount} {pendingChangesCount === 1 ? 'Änderung' : 'Änderungen'}
            </Badge>
            <span className="text-sm text-warning-foreground">
              Nicht gespeicherte Änderungen - nur für Sie sichtbar
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onDiscardChanges}
              disabled={isSaving}
            >
              <X className="h-4 w-4 mr-2" />
              Verwerfen
            </Button>
            <Button
              size="sm"
              onClick={onSaveChanges}
              disabled={isSaving}
              className="bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600 text-white"
            >
              <Save className="h-4 w-4 mr-2" />
              {isSaving ? 'Speichert...' : 'Alle speichern'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
