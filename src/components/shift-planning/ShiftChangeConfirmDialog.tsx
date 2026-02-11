import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowRight, AlertTriangle, Clock, Calendar, User } from 'lucide-react';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { ShiftTemplate } from './ShiftTemplateSelector';

export interface ExistingShift {
  agentId: string;
  agentName: string;
  date: string;
  currentShiftType: string;
  currentStart: string;
  currentEnd: string;
}

interface ShiftChangeConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingShifts: ExistingShift[];
  newTemplate: ShiftTemplate;
  newWorkDays?: number[];
  weekStart?: string;
  overrideDate?: Date;
  onConfirm: () => void;
  isLoading?: boolean;
}

const WEEKDAY_NAMES: Record<number, string> = {
  0: 'Sonntag',
  1: 'Montag',
  2: 'Dienstag',
  3: 'Mittwoch',
  4: 'Donnerstag',
  5: 'Freitag',
  6: 'Samstag',
};

export function ShiftChangeConfirmDialog({
  open,
  onOpenChange,
  existingShifts,
  newTemplate,
  newWorkDays,
  weekStart,
  overrideDate,
  onConfirm,
  isLoading = false,
}: ShiftChangeConfirmDialogProps) {
  const groupedByAgent = existingShifts.reduce((acc, shift) => {
    if (!acc[shift.agentId]) {
      acc[shift.agentId] = {
        name: shift.agentName,
        shifts: [],
      };
    }
    acc[shift.agentId].shifts.push(shift);
    return acc;
  }, {} as Record<string, { name: string; shifts: ExistingShift[] }>);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            Schichtänderung bestätigen
          </DialogTitle>
          <DialogDescription>
            Folgende Agenten haben bereits geplante Schichten, die überschrieben werden:
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* New Shift Info */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="h-4 w-4 text-primary" />
              <span className="font-medium">Neue Schicht:</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="border-primary text-primary">
                {newTemplate.name}
              </Badge>
              <span className="text-sm text-muted-foreground">
                {newTemplate.start} - {newTemplate.end} ({newTemplate.hours}h)
              </span>
            </div>
            {newWorkDays && newWorkDays.length > 0 && (
              <div className="mt-2 text-sm text-muted-foreground">
                Arbeitstage: {newWorkDays.map(d => WEEKDAY_NAMES[d]).join(', ')}
              </div>
            )}
            {overrideDate && (
              <div className="mt-2 text-sm text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {format(overrideDate, 'EEEE, dd.MM.yyyy', { locale: de })}
              </div>
            )}
          </div>

          {/* Changes per Agent */}
          <div className="space-y-3">
            <h4 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
              Änderungen pro Agent
            </h4>
            
            {Object.entries(groupedByAgent).map(([agentId, data]) => (
              <div
                key={agentId}
                className="rounded-lg border bg-card p-4 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{data.name}</span>
                  <Badge variant="secondary" className="text-xs">
                    {data.shifts.length} Schicht{data.shifts.length > 1 ? 'en' : ''}
                  </Badge>
                </div>

                <div className="space-y-2">
                  {data.shifts.map((shift, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3 text-sm bg-muted/50 rounded-md p-2"
                    >
                      {/* Before */}
                      <div className="flex-1 text-center">
                        <div className="text-xs text-muted-foreground mb-1">Vorher</div>
                        <Badge variant="outline" className="border-destructive/50 text-destructive">
                          {shift.currentShiftType}
                        </Badge>
                        <div className="text-xs text-muted-foreground mt-1">
                          {shift.currentStart} - {shift.currentEnd}
                        </div>
                      </div>

                      {/* Arrow */}
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />

                      {/* After */}
                      <div className="flex-1 text-center">
                        <div className="text-xs text-muted-foreground mb-1">Nachher</div>
                        <Badge variant="outline" className="border-green-500/50 text-green-600 dark:text-green-400">
                          {newTemplate.name}
                        </Badge>
                        <div className="text-xs text-muted-foreground mt-1">
                          {newTemplate.start} - {newTemplate.end}
                        </div>
                      </div>

                      {/* Date */}
                      <div className="text-xs text-muted-foreground shrink-0">
                        {format(new Date(shift.date), 'dd.MM.', { locale: de })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            Abbrechen
          </Button>
          <Button
            onClick={onConfirm}
            disabled={isLoading}
            className="bg-amber-500 hover:bg-amber-600 text-white"
          >
            {isLoading ? 'Wird gespeichert...' : 'Änderungen bestätigen'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
