import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { format, startOfYear, addMonths, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isWeekend, getDay } from "date-fns";
import { de } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface VacationRequest {
  id: string;
  agent_id: string;
  start_date: string;
  end_date: string;
  reason?: string;
  status: 'requested' | 'approved' | 'rejected';
  wmf_feedback?: string;
  agent_name: string;
  agent_email: string;
}

interface VacationYearCalendarProps {
  vacationRequests: VacationRequest[];
  onMonthSelect?: (month: Date) => void;
}

const MONTH_NAMES = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember"
];

const WEEKDAY_NAMES = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function VacationYearCalendar({ vacationRequests, onMonthSelect }: VacationYearCalendarProps) {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<Date | null>(null);

  // Create a map of dates to vacation statuses
  const vacationsByDate = useMemo(() => {
    const map = new Map<string, { status: 'requested' | 'approved' | 'rejected'; requests: VacationRequest[] }>();
    
    vacationRequests.forEach(request => {
      const start = new Date(request.start_date);
      const end = new Date(request.end_date);
      const days = eachDayOfInterval({ start, end });
      
      days.forEach(day => {
        const dateKey = format(day, 'yyyy-MM-dd');
        const existing = map.get(dateKey);
        
        if (!existing) {
          map.set(dateKey, { status: request.status, requests: [request] });
        } else {
          existing.requests.push(request);
          // Priority: approved > requested > rejected
          if (request.status === 'approved') {
            existing.status = 'approved';
          } else if (request.status === 'requested' && existing.status !== 'approved') {
            existing.status = 'requested';
          }
        }
      });
    });
    
    return map;
  }, [vacationRequests]);

  // Get vacation count per status for a month
  const getMonthStats = (monthIndex: number) => {
    const monthStart = new Date(selectedYear, monthIndex, 1);
    const monthEnd = endOfMonth(monthStart);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    
    let approved = 0;
    let requested = 0;
    let rejected = 0;
    
    days.forEach(day => {
      const dateKey = format(day, 'yyyy-MM-dd');
      const vacation = vacationsByDate.get(dateKey);
      if (vacation) {
        if (vacation.status === 'approved') approved++;
        else if (vacation.status === 'requested') requested++;
        else if (vacation.status === 'rejected') rejected++;
      }
    });
    
    return { approved, requested, rejected };
  };

  // Render a mini calendar for a month
  const renderMiniMonth = (monthIndex: number) => {
    const monthStart = new Date(selectedYear, monthIndex, 1);
    const monthEnd = endOfMonth(monthStart);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    const stats = getMonthStats(monthIndex);
    const totalVacationDays = stats.approved + stats.requested + stats.rejected;
    
    const firstDayOfWeek = getDay(monthStart);
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
    
    return (
      <Card 
        key={monthIndex}
        className={cn(
          "cursor-pointer hover:shadow-md transition-all hover:border-primary/50",
          selectedMonth && isSameMonth(selectedMonth, monthStart) && "ring-2 ring-primary"
        )}
        onClick={() => setSelectedMonth(monthStart)}
      >
        <CardHeader className="py-2 px-3 pb-1">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold">
              {MONTH_NAMES[monthIndex]}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="px-2 pb-2 pt-0">
          {/* Days grid - no weekday headers, just colored blocks */}
          <div className="grid grid-cols-7 gap-[2px]">
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="aspect-square" />
            ))}
            
            {days.map(day => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const vacation = vacationsByDate.get(dateKey);
              const isWeekendDay = isWeekend(day);
              const requests = vacation?.requests || [];
              
              // Collect unique statuses
              const statuses = [...new Set(requests.map(r => r.status))];
              const hasMultipleStatuses = statuses.length > 1;
              
              return (
                <div
                  key={dateKey}
                  className={cn(
                    "aspect-square rounded-[3px] overflow-hidden",
                    !vacation && !isWeekendDay && "bg-muted/40",
                    isWeekendDay && !vacation && "bg-muted/20",
                    vacation && !hasMultipleStatuses && vacation.status === 'approved' && "bg-green-500",
                    vacation && !hasMultipleStatuses && vacation.status === 'requested' && "bg-yellow-500",
                    vacation && !hasMultipleStatuses && vacation.status === 'rejected' && "bg-red-400"
                  )}
                  title={vacation 
                    ? requests.map(r => `${r.agent_name} (${r.status === 'approved' ? 'Genehmigt' : r.status === 'requested' ? 'Ausstehend' : 'Abgelehnt'})`).join(', ')
                    : format(day, 'dd.MM.')
                  }
                >
                  {hasMultipleStatuses && (
                    <div className="flex h-full w-full">
                      {statuses.map((s, i) => (
                        <div
                          key={i}
                          className={cn(
                            "flex-1 h-full",
                            s === 'approved' && "bg-green-500",
                            s === 'requested' && "bg-yellow-500",
                            s === 'rejected' && "bg-red-400"
                          )}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          
          {/* Summary line */}
          {totalVacationDays > 0 ? (
            <div className="flex items-center gap-2 mt-2 text-[11px]">
              {stats.approved > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-green-500 inline-block" />
                  <span className="font-medium">{stats.approved}</span>
                </span>
              )}
              {stats.requested > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-yellow-500 inline-block" />
                  <span className="font-medium">{stats.requested}</span>
                </span>
              )}
              {stats.rejected > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />
                  <span className="font-medium">{stats.rejected}</span>
                </span>
              )}
            </div>
          ) : (
            <p className="text-[10px] text-muted-foreground/50 mt-2">Kein Urlaub</p>
          )}
        </CardContent>
      </Card>
    );
  };

  // Render detailed month view
  const renderDetailedMonth = () => {
    if (!selectedMonth) return null;
    
    const monthStart = startOfMonth(selectedMonth);
    const monthEnd = endOfMonth(selectedMonth);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    const firstDayOfWeek = getDay(monthStart);
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
    const totalDays = days.length;
    
    // Get unique vacation requests for this month
    const monthRequests = new Map<string, VacationRequest>();
    days.forEach(day => {
      const dateKey = format(day, 'yyyy-MM-dd');
      const vacation = vacationsByDate.get(dateKey);
      if (vacation) {
        vacation.requests.forEach(req => {
          monthRequests.set(req.id, req);
        });
      }
    });

    const requestsList = Array.from(monthRequests.values());
    
    // Group by agent for Gantt view
    const agentGroups = new Map<string, VacationRequest[]>();
    requestsList.forEach(req => {
      const existing = agentGroups.get(req.agent_id) || [];
      existing.push(req);
      agentGroups.set(req.agent_id, existing);
    });
    
    // Calculate bar position for a request within the month
    const getBarStyle = (req: VacationRequest) => {
      const reqStart = new Date(req.start_date);
      const reqEnd = new Date(req.end_date);
      const clampedStart = reqStart < monthStart ? monthStart : reqStart;
      const clampedEnd = reqEnd > monthEnd ? monthEnd : reqEnd;
      const startDay = clampedStart.getDate(); // 1-based
      const endDay = clampedEnd.getDate();
      const left = ((startDay - 1) / totalDays) * 100;
      const width = ((endDay - startDay + 1) / totalDays) * 100;
      return { left: `${left}%`, width: `${width}%` };
    };

    const statusColor = (status: string) => {
      if (status === 'approved') return 'bg-green-500';
      if (status === 'requested') return 'bg-yellow-500';
      return 'bg-red-500';
    };

    const statusLabel = (status: string) => {
      if (status === 'approved') return 'Genehmigt';
      if (status === 'requested') return 'Ausstehend';
      return 'Abgelehnt';
    };
    
    return (
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              {format(selectedMonth, 'MMMM yyyy', { locale: de })}
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setSelectedMonth(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Calendar grid with multi-agent dots */}
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_NAMES.map(day => (
              <div key={day} className="text-xs text-center text-muted-foreground font-medium py-2">
                {day}
              </div>
            ))}
            
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[3.5rem]" />
            ))}
            
            {days.map(day => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const vacation = vacationsByDate.get(dateKey);
              const isWeekendDay = isWeekend(day);
              const requests = vacation?.requests || [];
              const hasMultiple = requests.length > 1;
              
              return (
                <div
                  key={dateKey}
                  className={cn(
                    "min-h-[3.5rem] flex flex-col items-center justify-start pt-1 text-sm rounded-md border relative overflow-hidden",
                    isWeekendDay && "text-muted-foreground bg-muted/50",
                    !vacation && !isWeekendDay && "border-border",
                    requests.length === 1 && statusColor(requests[0].status) + " text-white border-transparent"
                  )}
                  title={requests.map(r => `${r.agent_name}: ${format(new Date(r.start_date), 'dd.MM.')} - ${format(new Date(r.end_date), 'dd.MM.')} (${statusLabel(r.status)})`).join('\n')}
                >
                  <span className={cn("text-xs font-medium", hasMultiple && "text-foreground")}>{format(day, 'd')}</span>
                  {hasMultiple && (
                    <div className="flex flex-col items-center gap-px mt-0.5 w-full">
                      {requests.slice(0, 3).map((r, i) => (
                        <div
                          key={i}
                          className={cn("w-full flex items-center justify-center py-px", statusColor(r.status))}
                        >
                          <span className="text-[7px] text-white font-medium truncate px-0.5 leading-none">
                            {r.agent_name.split(' ')[0]}
                          </span>
                        </div>
                      ))}
                      {requests.length > 3 && (
                        <span className="text-[7px] text-muted-foreground">+{requests.length - 3}</span>
                      )}
                    </div>
                  )}
                  {requests.length === 1 && (
                    <span className="text-[8px] truncate max-w-full px-0.5 leading-tight">
                      {requests[0].agent_name.split(' ')[0]}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          
          {/* Gantt-style agent timeline */}
          {agentGroups.size > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Urlaubszeitraum pro Agent:</h4>
              
              {/* Day scale header */}
              <div className="flex items-end gap-2">
                <div className="w-[140px] shrink-0" />
                <div className="flex-1 flex">
                  {days.map(day => {
                    const isWe = isWeekend(day);
                    return (
                      <div
                        key={day.toISOString()}
                        className={cn(
                          "flex-1 text-center text-[9px] pb-0.5 border-b",
                          isWe ? "text-muted-foreground/50 border-muted/50" : "text-muted-foreground border-border"
                        )}
                      >
                        {format(day, 'd')}
                      </div>
                    );
                  })}
                </div>
              </div>
              
              {/* Agent rows */}
              {Array.from(agentGroups.entries()).map(([agentId, reqs]) => {
                // Calculate working days count for this agent
                const agentWorkDays = reqs.reduce((sum, req) => {
                  const s = new Date(req.start_date) < monthStart ? monthStart : new Date(req.start_date);
                  const e = new Date(req.end_date) > monthEnd ? monthEnd : new Date(req.end_date);
                  const reqDays = eachDayOfInterval({ start: s, end: e });
                  return sum + reqDays.filter(d => !isWeekend(d)).length;
                }, 0);

                return (
                  <div key={agentId} className="flex items-end gap-2 pt-4">
                    <div className="w-[140px] shrink-0 flex flex-col">
                      <span className="text-sm font-medium truncate" title={reqs[0].agent_name}>
                        {reqs[0].agent_name}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {agentWorkDays} Arbeitstag{agentWorkDays !== 1 ? 'e' : ''} &middot; {reqs.map(r => `${format(new Date(r.start_date), 'dd.MM.')}–${format(new Date(r.end_date), 'dd.MM.')}`).join(', ')}
                      </span>
                    </div>
                    <div className="flex-1 relative" style={{ height: '2.5rem' }}>
                      {/* Background grid */}
                      <div className="flex h-full rounded-md overflow-hidden">
                        {days.map(day => {
                          const dateKey = format(day, 'yyyy-MM-dd');
                          const isWe = isWeekend(day);
                          return (
                            <div
                              key={dateKey}
                              className={cn(
                                "flex-1 h-full",
                                isWe ? "bg-muted/30" : "bg-muted/10"
                              )}
                            />
                          );
                        })}
                      </div>
                      {/* Overlay bars with rounded corners */}
                      {reqs.map(req => {
                        const reqStart = new Date(req.start_date);
                        const reqEnd = new Date(req.end_date);
                        const clampedStart = reqStart < monthStart ? monthStart : reqStart;
                        const clampedEnd = reqEnd > monthEnd ? monthEnd : reqEnd;
                        const startPos = ((clampedStart.getDate() - 1) / totalDays) * 100;
                        const endPos = (clampedEnd.getDate() / totalDays) * 100;
                        const barWidth = endPos - startPos;
                        const midPos = startPos + barWidth / 2;
                        return (
                          <div key={req.id}>
                            {/* The bar itself */}
                            <div
                              className={cn(
                                "absolute top-0 h-full rounded-lg shadow-sm",
                                statusColor(req.status)
                              )}
                              style={{ left: `${startPos}%`, width: `${barWidth}%` }}
                              title={`${format(reqStart, 'dd.MM.')} - ${format(reqEnd, 'dd.MM.yyyy')} (${statusLabel(req.status)})`}
                            />
                            {/* Start label */}
                            <span
                              className="absolute -top-4 text-[10px] font-semibold text-foreground whitespace-nowrap z-10"
                              style={{ left: `${startPos}%` }}
                            >
                              {format(reqStart, 'dd.MM.')}
                            </span>
                            {/* End label */}
                            <span
                              className="absolute -top-4 text-[10px] font-semibold text-foreground whitespace-nowrap z-10 -translate-x-full"
                              style={{ left: `${endPos}%` }}
                            >
                              {format(reqEnd, 'dd.MM.')}
                            </span>
                            {/* Status centered */}
                            <span
                              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 text-[9px] font-bold text-white whitespace-nowrap z-10 drop-shadow-md"
                              style={{ left: `${midPos}%` }}
                            >
                              {statusLabel(req.status)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          
          {agentGroups.size === 0 && (
            <p className="text-center text-muted-foreground py-4">
              Keine Urlaubsanträge in diesem Monat.
            </p>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-4">
      {/* Year navigation */}
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={() => setSelectedYear(y => y - 1)}>
          <ChevronLeft className="h-4 w-4 mr-1" />
          {selectedYear - 1}
        </Button>
        <h2 className="text-xl font-semibold">{selectedYear}</h2>
        <Button variant="outline" size="sm" onClick={() => setSelectedYear(y => y + 1)}>
          {selectedYear + 1}
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
      
      {/* Legend */}
      <div className="flex items-center gap-4 justify-center">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-green-500" />
          <span className="text-sm">Genehmigt</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-yellow-500" />
          <span className="text-sm">Ausstehend</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-red-500" />
          <span className="text-sm">Abgelehnt</span>
        </div>
      </div>
      
      {/* Months grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {Array.from({ length: 12 }, (_, i) => renderMiniMonth(i))}
      </div>
      
      {/* Detailed month view */}
      {renderDetailedMonth()}
    </div>
  );
}
