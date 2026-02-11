import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { format, endOfMonth, eachDayOfInterval, isSameMonth, isWeekend, getDay } from "date-fns";
import { de } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface SickDayEntry {
  id: string;
  agent_id: string;
  date: string;
  reason?: string | null;
}

interface SickRequestEntry {
  id: string;
  agent_id: string;
  date: string;
  reason: string | null;
  status: string;
  wmf_feedback: string | null;
  created_at: string;
}

interface SickDayYearCalendarProps {
  sickDays: SickDayEntry[];
  sickRequests: SickRequestEntry[];
  agentName: string;
}

const MONTH_NAMES = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember"
];

const WEEKDAY_NAMES = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function SickDayYearCalendar({ sickDays, sickRequests, agentName }: SickDayYearCalendarProps) {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<Date | null>(null);

  // Map dates to sick status
  const sickByDate = useMemo(() => {
    const map = new Map<string, { type: 'confirmed' | 'pending' | 'rejected'; reason?: string | null; feedback?: string | null }>();

    // Confirmed sick days
    sickDays.forEach(sd => {
      map.set(sd.date, { type: 'confirmed', reason: sd.reason });
    });

    // Requests (pending/rejected override only if not already confirmed)
    sickRequests.forEach(req => {
      if (req.status === 'approved') {
        // Already covered by sick_days
        if (!map.has(req.date)) {
          map.set(req.date, { type: 'confirmed', reason: req.reason });
        }
      } else if (req.status === 'pending') {
        if (!map.has(req.date)) {
          map.set(req.date, { type: 'pending', reason: req.reason });
        }
      } else if (req.status === 'rejected') {
        if (!map.has(req.date)) {
          map.set(req.date, { type: 'rejected', reason: req.reason, feedback: req.wmf_feedback });
        }
      }
    });

    return map;
  }, [sickDays, sickRequests]);

  const getMonthStats = (monthIndex: number) => {
    const monthStart = new Date(selectedYear, monthIndex, 1);
    const monthEnd = endOfMonth(monthStart);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

    let confirmed = 0;
    let pending = 0;
    let rejected = 0;

    days.forEach(day => {
      const dateKey = format(day, 'yyyy-MM-dd');
      const entry = sickByDate.get(dateKey);
      if (entry) {
        if (entry.type === 'confirmed') confirmed++;
        else if (entry.type === 'pending') pending++;
        else if (entry.type === 'rejected') rejected++;
      }
    });

    return { confirmed, pending, rejected };
  };

  // Get list entries for a date range
  const getListEntries = (startDate: Date, endDate: Date) => {
    const days = eachDayOfInterval({ start: startDate, end: endDate });
    const entries: { date: string; type: string; reason?: string | null; feedback?: string | null }[] = [];

    days.forEach(day => {
      const dateKey = format(day, 'yyyy-MM-dd');
      const entry = sickByDate.get(dateKey);
      if (entry) {
        entries.push({ date: dateKey, ...entry });
      }
    });

    return entries.sort((a, b) => a.date.localeCompare(b.date));
  };

  const renderMiniMonth = (monthIndex: number) => {
    const monthStart = new Date(selectedYear, monthIndex, 1);
    const monthEnd = endOfMonth(monthStart);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    const stats = getMonthStats(monthIndex);

    const firstDayOfWeek = getDay(monthStart);
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

    return (
      <Card
        key={monthIndex}
        className={cn(
          "cursor-pointer hover:shadow-lg transition-all hover:border-primary/50",
          selectedMonth && isSameMonth(selectedMonth, monthStart) && "ring-2 ring-primary"
        )}
        onClick={() => setSelectedMonth(monthStart)}
      >
        <CardHeader className="py-2 px-3">
          <CardTitle className="text-sm font-medium text-center">
            {MONTH_NAMES[monthIndex]}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-2">
          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {WEEKDAY_NAMES.map(day => (
              <div key={day} className="text-[10px] text-center text-muted-foreground font-medium">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="h-5" />
            ))}

            {days.map(day => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const entry = sickByDate.get(dateKey);
              const isWeekendDay = isWeekend(day);

              return (
                <div
                  key={dateKey}
                  className={cn(
                    "h-5 w-5 flex items-center justify-center text-[10px] rounded-sm",
                    isWeekendDay && "text-muted-foreground",
                    entry?.type === 'confirmed' && "bg-red-500 text-white",
                    entry?.type === 'pending' && "bg-yellow-500 text-white",
                    entry?.type === 'rejected' && "bg-muted-foreground/30 text-muted-foreground line-through"
                  )}
                >
                  {format(day, 'd')}
                </div>
              );
            })}
          </div>

          <div className="flex justify-center gap-1 mt-2">
            {stats.confirmed > 0 && (
              <Badge variant="outline" className="text-[10px] px-1 py-0 bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 border-red-300">
                {stats.confirmed}
              </Badge>
            )}
            {stats.pending > 0 && (
              <Badge variant="outline" className="text-[10px] px-1 py-0 bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border-yellow-300">
                {stats.pending}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  // Determine list entries based on selection
  const yearStart = new Date(selectedYear, 0, 1);
  const yearEnd = new Date(selectedYear, 11, 31);
  const listEntries = selectedMonth
    ? getListEntries(selectedMonth, endOfMonth(selectedMonth))
    : getListEntries(yearStart, yearEnd);

  return (
    <div className="space-y-4">
      {/* Year navigation */}
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={() => setSelectedYear(y => y - 1)}>
          <ChevronLeft className="h-4 w-4 mr-1" />
          {selectedYear - 1}
        </Button>
        <h2 className="text-xl font-semibold">
          {agentName} - {selectedYear}
        </h2>
        <Button variant="outline" size="sm" onClick={() => setSelectedYear(y => y + 1)}>
          {selectedYear + 1}
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 justify-center">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-red-500" />
          <span className="text-sm">Bestätigt</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-yellow-500" />
          <span className="text-sm">Ausstehend</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-muted-foreground/30" />
          <span className="text-sm">Abgelehnt</span>
        </div>
      </div>

      {/* Months grid or detailed month view */}
      {selectedMonth ? (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">
                {format(selectedMonth, 'MMMM yyyy', { locale: de })}
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setSelectedMonth(null)}>
                <X className="h-4 w-4 mr-1" />
                Jahresübersicht
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              const monthStart = selectedMonth;
              const monthEnd2 = endOfMonth(selectedMonth);
              const days = eachDayOfInterval({ start: monthStart, end: monthEnd2 });
              const firstDayOfWeek = getDay(monthStart);
              const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

              return (
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAY_NAMES.map(day => (
                    <div key={day} className="text-xs text-center text-muted-foreground font-medium py-2">
                      {day}
                    </div>
                  ))}

                  {Array.from({ length: startOffset }).map((_, i) => (
                    <div key={`empty-${i}`} className="h-10" />
                  ))}

                  {days.map(day => {
                    const dateKey = format(day, 'yyyy-MM-dd');
                    const entry = sickByDate.get(dateKey);
                    const isWeekendDay = isWeekend(day);

                    return (
                      <div
                        key={dateKey}
                        className={cn(
                          "h-10 flex items-center justify-center text-sm rounded-md border",
                          isWeekendDay && "text-muted-foreground bg-muted/50",
                          entry?.type === 'confirmed' && "bg-red-500 text-white border-red-600",
                          entry?.type === 'pending' && "bg-yellow-500 text-white border-yellow-600",
                          entry?.type === 'rejected' && "bg-muted-foreground/30 text-muted-foreground border-border line-through",
                          !entry && !isWeekendDay && "border-border"
                        )}
                        title={entry?.reason || undefined}
                      >
                        {format(day, 'd')}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {Array.from({ length: 12 }, (_, i) => renderMiniMonth(i))}
        </div>
      )}

      {/* Sick days list */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">
            Kranktage {selectedMonth ? format(selectedMonth, 'MMMM yyyy', { locale: de }) : selectedYear}
            <Badge variant="outline" className="ml-2">{listEntries.length} Tage</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {listEntries.length > 0 ? (
            <div className="space-y-2">
              {listEntries.map((entry) => (
                <div
                  key={entry.date}
                  className={cn(
                    "flex items-center justify-between p-3 rounded-md text-sm border",
                    entry.type === 'confirmed' && "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800",
                    entry.type === 'pending' && "bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800",
                    entry.type === 'rejected' && "bg-muted/50 border-border"
                  )}
                >
                  <div>
                    <span className="font-medium">
                      {format(new Date(entry.date), 'EEEE, dd.MM.yyyy', { locale: de })}
                    </span>
                    {entry.reason && (
                      <span className="text-muted-foreground ml-2">- {entry.reason}</span>
                    )}
                    {entry.feedback && (
                      <span className="text-muted-foreground ml-2">(Feedback: {entry.feedback})</span>
                    )}
                  </div>
                  <Badge
                    variant={entry.type === 'confirmed' ? 'destructive' : entry.type === 'pending' ? 'default' : 'secondary'}
                  >
                    {entry.type === 'confirmed' ? 'Bestätigt' : entry.type === 'pending' ? 'Ausstehend' : 'Abgelehnt'}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-4">
              Keine Kranktage in diesem Zeitraum.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
