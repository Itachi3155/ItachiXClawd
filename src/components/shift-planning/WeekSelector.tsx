import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { format, startOfWeek, addWeeks, subWeeks } from 'date-fns';
import { de } from 'date-fns/locale';

interface WeekSelectorProps {
  selectedWeek: Date;
  onWeekChange: (week: Date) => void;
}

export function WeekSelector({ selectedWeek, onWeekChange }: WeekSelectorProps) {
  const weekStart = startOfWeek(selectedWeek, { weekStartsOn: 1 });
  const weekNumber = format(weekStart, 'I', { locale: de });
  const dateRange = `${format(weekStart, 'dd.MM.')} - ${format(addWeeks(weekStart, 1), 'dd.MM.yyyy')}`;

  const goToPreviousWeek = () => {
    onWeekChange(subWeeks(selectedWeek, 1));
  };

  const goToNextWeek = () => {
    onWeekChange(addWeeks(selectedWeek, 1));
  };

  const goToCurrentWeek = () => {
    onWeekChange(new Date());
  };

  return (
    <div className="flex items-center gap-4 p-4 bg-card rounded-lg border">
      <Button
        variant="outline"
        size="icon"
        onClick={goToPreviousWeek}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <div className="flex-1 text-center">
        <div className="text-lg font-semibold">KW {weekNumber}</div>
        <div className="text-sm text-muted-foreground">{dateRange}</div>
      </div>

      <Button
        variant="outline"
        size="icon"
        onClick={goToNextWeek}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>

      <Button
        variant="outline"
        onClick={goToCurrentWeek}
      >
        <Calendar className="h-4 w-4 mr-2" />
        Aktuelle Woche
      </Button>
    </div>
  );
}
