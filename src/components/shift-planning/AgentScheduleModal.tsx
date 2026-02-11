import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Calendar, CheckCircle2, XCircle } from 'lucide-react';
import { SHIFT_LABELS } from '@/lib/constants/shiftColors';

interface AgentScheduleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentName: string;
  schedule: {
    shift_type: string;
    shift_start: string;
    shift_end: string;
    day_off: number;
    work_days: number[];
  } | null;
}

const DAY_NAMES = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const DAY_NAMES_FULL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export function AgentScheduleModal({
  open,
  onOpenChange,
  agentName,
  schedule,
}: AgentScheduleModalProps) {
  if (!schedule) return null;

  const shiftTypeLabel = SHIFT_LABELS[schedule.shift_type as keyof typeof SHIFT_LABELS] || schedule.shift_type;

  // Convert day_off: 1=Monday, 7=Sunday to array index: 0=Sunday, 1=Monday
  const dayOffIndex = schedule.day_off === 7 ? 0 : schedule.day_off;
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" />
            {agentName}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Shift Info */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Schichttyp:</span>
              <Badge variant="secondary">{shiftTypeLabel}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Arbeitszeit:</span>
              <span className="text-sm">{schedule.shift_start} - {schedule.shift_end}</span>
            </div>
          </div>

          {/* Week Overview */}
          <div className="border-t pt-4">
            <h4 className="text-sm font-semibold mb-3">Wochenübersicht</h4>
            <div className="grid grid-cols-7 gap-1">
              {DAY_NAMES.map((dayName, index) => {
                const isWorkDay = schedule.work_days.includes(index === 0 ? 7 : index);
                const isDayOff = index === dayOffIndex;
                
                return (
                  <div
                    key={index}
                    className={`
                      relative flex flex-col items-center p-2 rounded-lg text-center
                      ${isWorkDay 
                        ? 'bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800' 
                        : 'bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800'}
                    `}
                  >
                    <span className="text-xs font-medium mb-1">{dayName}</span>
                    {isWorkDay ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Summary */}
          <div className="border-t pt-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Arbeitstage:</span>
              <span className="font-semibold text-green-600 dark:text-green-400">
                {schedule.work_days.length} Tage
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Freier Tag:</span>
              <span className="font-semibold text-red-600 dark:text-red-400">
                {DAY_NAMES_FULL[dayOffIndex]}
              </span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
