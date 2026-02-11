import React, { useState, useEffect } from 'react';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subMonths, startOfYear } from 'date-fns';
import { de } from 'date-fns/locale';
import { CalendarIcon, Clock, Coffee, UtensilsCrossed, TrendingUp, TrendingDown } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { calculateAgentDailyHours, DailyHoursResult, DayTimeRecord } from '@/lib/utils/agentDailyHoursCalculator';
import { STATUS_LABELS, STATUS_COLORS, DayStatus } from '@/lib/constants/statusTypes';

interface AgentTimeTrackingDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentId: string;
  agentName: string;
}

export function AgentTimeTrackingDetailModal({
  open,
  onOpenChange,
  agentId,
  agentName
}: AgentTimeTrackingDetailModalProps) {
  const [startDate, setStartDate] = useState<Date>(startOfMonth(new Date()));
  const [endDate, setEndDate] = useState<Date>(new Date());
  const [data, setData] = useState<DailyHoursResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && agentId) {
      fetchData();
    }
  }, [open, agentId, startDate, endDate]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const result = await calculateAgentDailyHours(agentId, startDate, endDate);
      setData(result);
    } catch (error) {
      console.error('Error fetching agent daily hours:', error);
    } finally {
      setLoading(false);
    }
  };

  const setQuickRange = (range: 'week' | 'month' | 'lastMonth' | 'year') => {
    const now = new Date();
    switch (range) {
      case 'week':
        setStartDate(startOfWeek(now, { weekStartsOn: 1 }));
        setEndDate(endOfWeek(now, { weekStartsOn: 1 }));
        break;
      case 'month':
        setStartDate(startOfMonth(now));
        setEndDate(now);
        break;
      case 'lastMonth':
        const lastMonth = subMonths(now, 1);
        setStartDate(startOfMonth(lastMonth));
        setEndDate(endOfMonth(lastMonth));
        break;
      case 'year':
        setStartDate(startOfYear(now));
        setEndDate(now);
        break;
    }
  };

  const formatHours = (hours: number): string => {
    if (hours === 0) return '-';
    return `${hours.toFixed(1)}h`;
  };

  const formatMinutes = (minutes: number): string => {
    if (minutes === 0) return '-';
    return `${minutes} min`;
  };

  const formatDelta = (delta: number): React.ReactNode => {
    if (delta === 0) return <span className="text-muted-foreground">0.0h</span>;
    if (delta > 0) {
      return <span className="text-green-600 dark:text-green-400 font-medium">+{delta.toFixed(1)}h</span>;
    }
    return <span className="text-red-600 dark:text-red-400 font-medium">{delta.toFixed(1)}h</span>;
  };

  const getStatusBadge = (status: DayStatus) => {
    const label = STATUS_LABELS[status] || status;
    const colorClass = STATUS_COLORS[status] || STATUS_COLORS.no_schedule;
    
    return (
      <Badge variant="outline" className={cn("border", colorClass)}>
        {label}
      </Badge>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Zeiterfassung: {agentName}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
          {/* Date Range Selection */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Von:</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="w-[140px] justify-start">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(startDate, 'dd.MM.yyyy')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={(date) => date && setStartDate(date)}
                    locale={de}
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Bis:</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="w-[140px] justify-start">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(endDate, 'dd.MM.yyyy')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={endDate}
                    onSelect={(date) => date && setEndDate(date)}
                    locale={de}
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex gap-1 ml-auto">
              <Button variant="outline" size="sm" onClick={() => setQuickRange('week')}>
                Diese Woche
              </Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange('month')}>
                Dieser Monat
              </Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange('lastMonth')}>
                Letzter Monat
              </Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange('year')}>
                Dieses Jahr
              </Button>
            </div>
          </div>

          {/* Summary Cards */}
          {data && !loading && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="bg-muted/50 rounded-lg p-3">
                <div className="text-xs text-muted-foreground">Soll Gesamt</div>
                <div className="text-lg font-semibold">{data.totals.plannedHours.toFixed(1)}h</div>
              </div>
              <div className="bg-muted/50 rounded-lg p-3">
                <div className="text-xs text-muted-foreground">Ist Gesamt</div>
                <div className="text-lg font-semibold">{data.totals.actualHours.toFixed(1)}h</div>
              </div>
              <div className="bg-muted/50 rounded-lg p-3">
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Coffee className="h-3 w-3" /> Bezahlte Pause
                </div>
                <div className="text-lg font-semibold">{data.totals.paidBreakMinutes} min</div>
              </div>
              <div className="bg-muted/50 rounded-lg p-3">
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <UtensilsCrossed className="h-3 w-3" /> Unbezahlte Pause
                </div>
                <div className="text-lg font-semibold">{data.totals.unpaidBreakMinutes} min</div>
              </div>
              <div className={cn(
                "rounded-lg p-3",
                data.totals.delta >= 0 ? "bg-green-500/10" : "bg-red-500/10"
              )}>
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  {data.totals.delta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                  Plus/Minus
                </div>
                <div className={cn(
                  "text-lg font-semibold",
                  data.totals.delta >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                )}>
                  {data.totals.delta >= 0 ? '+' : ''}{data.totals.delta.toFixed(1)}h
                </div>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="flex-1 min-h-0 overflow-hidden border rounded-lg flex flex-col">
            <div className="bg-background border-b">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px]">Datum</TableHead>
                    <TableHead className="w-[80px]">Tag</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Soll</TableHead>
                    <TableHead className="text-right">Ist</TableHead>
                    <TableHead className="text-right">Bez. Pause</TableHead>
                    <TableHead className="text-right">Unbez. Pause</TableHead>
                    <TableHead className="text-right">+/-</TableHead>
                  </TableRow>
                </TableHeader>
              </Table>
            </div>
            <div className="flex-1 overflow-auto">
              <Table>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 8 }).map((_, j) => (
                        <TableCell key={j}>
                          <Skeleton className="h-4 w-full" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : data?.days.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      Keine Arbeitstage im ausgewaehlten Zeitraum
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.days.map((day) => (
                    <TableRow 
                      key={day.date}
                      className={cn(
                        day.status === 'vacation' && "bg-blue-500/5",
                        day.status === 'sick' && "bg-red-500/5",
                        day.status === 'absent' && "bg-red-500/5",
                        day.status === 'planned' && "bg-yellow-500/5",
                        (day.status === 'working' || day.status === 'pause_small' || day.status === 'pause_large') && "bg-green-500/5"
                      )}
                    >
                      <TableCell className="font-medium">
                        {format(new Date(day.date), 'dd.MM.yyyy')}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {day.dayName.slice(0, 2)}
                      </TableCell>
                      <TableCell>{getStatusBadge(day.status)}</TableCell>
                      <TableCell className="text-right">
                        <div className="text-sm">{formatHours(day.plannedHours)}</div>
                        {day.shiftStart && day.shiftEnd && (
                          <div className="text-xs text-muted-foreground">
                            {day.shiftStart}-{day.shiftEnd}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="text-sm">{formatHours(day.actualHours)}</div>
                        {day.actualStart && (
                          <div className="text-xs text-muted-foreground">
                            {day.actualStart}{day.actualEnd ? `-${day.actualEnd}` : ' ...'}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">{formatMinutes(day.paidBreakMinutes)}</TableCell>
                      <TableCell className="text-right">{formatMinutes(day.unpaidBreakMinutes)}</TableCell>
                      <TableCell className="text-right">{formatDelta(day.delta)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </div>

          {/* Footer with totals */}
          {data && !loading && data.days.length > 0 && (
            <div className="border-t pt-3">
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">
                  {data.totals.workedDays} Arbeitstage von {data.totals.plannedDays} geplanten Tagen
                </span>
                <div className="flex gap-4">
                  <span>Soll: <strong>{data.totals.plannedHours.toFixed(1)}h</strong></span>
                  <span>Ist: <strong>{data.totals.actualHours.toFixed(1)}h</strong></span>
                  <span className={cn(
                    "font-semibold",
                    data.totals.delta >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                  )}>
                    {data.totals.delta >= 0 ? '+' : ''}{data.totals.delta.toFixed(1)}h
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
