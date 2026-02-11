import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Edit2, ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { WorkSessionData } from "./types";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, parseISO, isSameDay } from "date-fns";
import { de } from "date-fns/locale";

interface AgentMonthlyViewProps {
  agents: { id: string; name: string }[];
  projectId: string;
  onEditDay: (session: WorkSessionData | null, date: string, agentId: string, agentName: string) => void;
}

interface ShiftOverride {
  date: string;
  shift_start: string;
  shift_end: string;
  shift_type: string;
}

interface DayData {
  date: string;
  session: WorkSessionData | null;
  plannedShift: ShiftOverride | null;
  isWeekend: boolean;
}

const getStatusBadge = (status: string | null, hasSession: boolean, hasPlannedShift: boolean, isFuture: boolean) => {
  if (!hasSession && !hasPlannedShift) {
    return <Badge variant="outline" className="text-muted-foreground">Frei</Badge>;
  }
  // Zukuenftige Tage mit Schicht = "Geplant"
  if (isFuture && hasPlannedShift && !hasSession) {
    return <Badge variant="secondary">Geplant</Badge>;
  }
  // Vergangene Tage ohne Session aber mit Schicht = "Fehlend"
  if (!hasSession && hasPlannedShift) {
    return <Badge variant="destructive">Fehlend</Badge>;
  }
  
  switch (status) {
    case 'finished':
      return <Badge className="bg-primary">Abgeschlossen</Badge>;
    case 'working':
      return <Badge className="bg-secondary text-secondary-foreground">Aktiv</Badge>;
    case 'pause_small':
    case 'pause_large':
      return <Badge variant="outline" className="border-primary">Pause</Badge>;
    case 'absent_no_show':
      return <Badge variant="destructive">Nicht erschienen</Badge>;
    default:
      return <Badge variant="outline">{status || '-'}</Badge>;
  }
};

const formatTime = (time: string | null) => {
  if (!time) return '-';
  try {
    const date = new Date(time);
    return format(date, 'HH:mm');
  } catch {
    return time.slice(0, 5);
  }
};

const formatMinutes = (minutes: number | null) => {
  if (minutes === null || minutes === undefined) return '-';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m`;
};

const formatHours = (hours: number | null) => {
  if (hours === null || hours === undefined) return '-';
  return `${hours.toFixed(2)}h`;
};

export default function AgentMonthlyView({ agents, projectId, onEditDay }: AgentMonthlyViewProps) {
  const [selectedAgent, setSelectedAgent] = useState<string>("");
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [sessions, setSessions] = useState<WorkSessionData[]>([]);
  const [plannedShifts, setPlannedShifts] = useState<ShiftOverride[]>([]);
  const [loading, setLoading] = useState(false);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  useEffect(() => {
    if (selectedAgent && projectId) {
      loadMonthData();
    }
  }, [selectedAgent, currentMonth, projectId]);

  const loadMonthData = async () => {
    if (!selectedAgent) return;
    
    setLoading(true);
    try {
      const startDate = format(monthStart, 'yyyy-MM-dd');
      const endDate = format(monthEnd, 'yyyy-MM-dd');

      // Parallel laden: Sessions und geplante Schichten
      const [sessionsResult, shiftsResult] = await Promise.all([
        supabase
          .from('work_sessions')
          .select('*')
          .eq('agent_id', selectedAgent)
          .eq('project_id', projectId)
          .gte('date', startDate)
          .lte('date', endDate)
          .order('date', { ascending: true }),
        supabase
          .from('shift_overrides')
          .select('date, shift_start, shift_end, shift_type')
          .eq('agent_id', selectedAgent)
          .gte('date', startDate)
          .lte('date', endDate)
      ]);

      if (sessionsResult.data) {
        setSessions(sessionsResult.data.map(s => ({
          ...s,
          agent_name: agents.find(a => a.id === selectedAgent)?.name || 'Unbekannt'
        })));
      }

      if (shiftsResult.data) {
        setPlannedShifts(shiftsResult.data);
      }
    } catch (error) {
      console.error('Error loading month data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getDayData = (day: Date): DayData => {
    const dateStr = format(day, 'yyyy-MM-dd');
    const session = sessions.find(s => s.date === dateStr) || null;
    const plannedShift = plannedShifts.find(s => s.date === dateStr) || null;
    const dayOfWeek = day.getDay();
    const isWeekend = dayOfWeek === 0; // Sonntag

    return { date: dateStr, session, plannedShift, isWeekend };
  };

  const calculateMonthlyTotals = () => {
    let totalPlanned = 0;
    let totalNet = 0;
    let totalGross = 0;
    let workDays = 0;

    daysInMonth.forEach(day => {
      const { session, plannedShift } = getDayData(day);
      if (session) {
        totalNet += session.net_hours || 0;
        totalGross += session.gross_hours || 0;
        workDays++;
      }
      if (plannedShift) {
        totalPlanned += session?.planned_hours || 8; // Default 8h
      }
    });

    return { totalPlanned, totalNet, totalGross, workDays, delta: totalNet - totalPlanned };
  };

  const previousMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const selectedAgentName = agents.find(a => a.id === selectedAgent)?.name || '';
  const totals = calculateMonthlyTotals();

  return (
    <div className="space-y-6">
      {/* Header mit Filter */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex gap-4 items-center">
          <Select value={selectedAgent} onValueChange={setSelectedAgent}>
            <SelectTrigger className="w-[250px]">
              <SelectValue placeholder="Mitarbeiter auswählen..." />
            </SelectTrigger>
            <SelectContent>
              {agents.map(agent => (
                <SelectItem key={agent.id} value={agent.id}>
                  {agent.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={previousMonth}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2 min-w-[180px] justify-center">
            <Calendar className="h-4 w-4" />
            <span className="font-medium">
              {format(currentMonth, 'MMMM yyyy', { locale: de })}
            </span>
          </div>
          <Button variant="outline" size="icon" onClick={nextMonth}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {!selectedAgent ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Bitte wählen Sie einen Mitarbeiter aus, um die Monatsübersicht anzuzeigen.
          </CardContent>
        </Card>
      ) : loading ? (
        <Card>
          <CardContent className="py-12 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Zusammenfassung */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <Card>
              <CardContent className="pt-4 pb-4">
                <div className="text-sm text-muted-foreground">Arbeitstage</div>
                <div className="text-2xl font-bold">{totals.workDays}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-4">
                <div className="text-sm text-muted-foreground">Soll (Stunden)</div>
                <div className="text-2xl font-bold">{totals.totalPlanned.toFixed(1)}h</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-4">
                <div className="text-sm text-muted-foreground">Ist Netto</div>
                <div className="text-2xl font-bold">{totals.totalNet.toFixed(1)}h</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-4">
                <div className="text-sm text-muted-foreground">Ist Brutto</div>
                <div className="text-2xl font-bold">{totals.totalGross.toFixed(1)}h</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-4">
                <div className="text-sm text-muted-foreground">Delta</div>
                <div className={`text-2xl font-bold ${totals.delta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {totals.delta >= 0 ? '+' : ''}{totals.delta.toFixed(1)}h
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tagesübersicht */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Tagesübersicht - {selectedAgentName}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[100px]">Datum</TableHead>
                      <TableHead>Tag</TableHead>
                      <TableHead>Geplant</TableHead>
                      <TableHead>Start</TableHead>
                      <TableHead>Ende</TableHead>
                      <TableHead>Kl. Pause</TableHead>
                      <TableHead>Gr. Pause</TableHead>
                      <TableHead>Brutto</TableHead>
                      <TableHead>Netto</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="w-[60px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {daysInMonth.map(day => {
                      const { date, session, plannedShift, isWeekend } = getDayData(day);
                      const dayOfWeek = format(day, 'EEE', { locale: de });
                      const isFuture = day > new Date();
                      
                      return (
                        <TableRow 
                          key={date} 
                          className={`${isWeekend ? 'bg-muted/30' : ''} ${isFuture ? 'opacity-50' : ''}`}
                        >
                          <TableCell className="font-medium">
                            {format(day, 'dd.MM.', { locale: de })}
                          </TableCell>
                          <TableCell>{dayOfWeek}</TableCell>
                          <TableCell>
                            {plannedShift ? (
                              <span className="text-sm">
                                {plannedShift.shift_start.slice(0, 5)} - {plannedShift.shift_end.slice(0, 5)}
                              </span>
                            ) : '-'}
                          </TableCell>
                          <TableCell>{formatTime(session?.start_time)}</TableCell>
                          <TableCell>{formatTime(session?.end_time)}</TableCell>
                          <TableCell>{formatMinutes(session?.pause_small_total_minutes)}</TableCell>
                          <TableCell>{formatMinutes(session?.pause_large_total_minutes)}</TableCell>
                          <TableCell>{formatHours(session?.gross_hours)}</TableCell>
                          <TableCell>{formatHours(session?.net_hours)}</TableCell>
                          <TableCell>
                            {getStatusBadge(session?.status || null, !!session, !!plannedShift, isFuture)}
                          </TableCell>
                          <TableCell>
                            {!isFuture && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => onEditDay(session, date, selectedAgent, selectedAgentName)}
                                title={session ? "Bearbeiten" : "Erstellen"}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
