import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { Clock, UserCheck, CalendarDays, Heart, CalendarIcon, Target, TrendingUp, Users, Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SHIFT_LABELS, SHIFT_COLORS } from '@/lib/constants/shiftColors';
import type { ShiftType } from '@/lib/constants/shiftColors';
import { toPng } from 'html-to-image';
import { toast } from 'sonner';

interface WorkStatus {
  agent_id: string;
  agent_name: string;
  shift_type: string;
  shift_start: string | null;
  shift_end: string | null;
  planned_hours: number;
  is_day_off: boolean;
  actual_start_time: string | null;
  actual_end_time: string | null;
  actual_hours: number;
  status: string;
  is_sick: boolean;
  sick_reason: string | null;
}

interface SickMarkingProps {
  userRole: 'hr' | 'teamleader';
  selectedDate?: Date;
}

// Shift priority for sorting - using actual German shift type names from DB
const SHIFT_PRIORITY: Record<string, number> = {
  'Frühschicht': 1,
  'Frühschicht_2': 1,
  'Frühschicht_Samstag': 1,
  'Mittelschicht': 2,
  'Mittelschicht_2': 2,
  'Spätschicht': 3,
  'Spätschicht_2': 3,
  'Spätschicht_Samstag': 3,
  'Teilzeit': 4,
  'Teilzeit_4h': 4,
  'Teilzeit_6h': 4,
  'Nachtschicht': 5,
  'Wochenende': 6,
  'Wochenende_Früh': 6,
  'Wochenende_Spät': 6,
  'Frei': 99,
  'Nicht_geplant': 99,
};

export default function TeamWorkStatusDashboard({ userRole }: SickMarkingProps) {
  const { toast: toastHook } = useToast();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [workStatuses, setWorkStatuses] = useState<WorkStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [sickDialog, setSickDialog] = useState<{ open: boolean; agent?: WorkStatus }>({ open: false });
  const [sickReason, setSickReason] = useState('');
  const dashboardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchWorkStatus();
  }, [format(selectedDate, 'yyyy-MM-dd')]);

  const fetchWorkStatus = async () => {
    try {
      setLoading(true);
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      
      const { data, error } = await supabase
        .rpc('get_team_work_status', { p_date: dateStr });

      if (error) throw error;
      
      const sortedData = (data || []).sort((a, b) => {
        const shiftA = SHIFT_PRIORITY[a.shift_type] || 999;
        const shiftB = SHIFT_PRIORITY[b.shift_type] || 999;
        
        if (shiftA !== shiftB) {
          return shiftA - shiftB;
        }
        
        return a.agent_name.localeCompare(b.agent_name, 'de');
      });
      
      setWorkStatuses(sortedData);
    } catch (error) {
      console.error('Error fetching work status:', error);
      toastHook({
        title: "Fehler",
        description: "Arbeitszeiten konnten nicht geladen werden.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!dashboardRef.current) return;

    try {
      // Theme-Hintergrund dynamisch ermitteln
      const computedStyle = getComputedStyle(document.documentElement);
      const bgColor = computedStyle.getPropertyValue('--background').trim();
      const backgroundColor = bgColor ? `hsl(${bgColor})` : '#ffffff';
      
      const dataUrl = await toPng(dashboardRef.current, {
        backgroundColor,
        quality: 1,
        pixelRatio: 2
      });
      
      const link = document.createElement('a');
      link.download = `Tagesübersicht-${format(selectedDate, 'dd-MM-yyyy', { locale: de })}.png`;
      link.href = dataUrl;
      link.click();
      
      toast.success('Export erfolgreich erstellt');
    } catch (error) {
      console.error('Export error:', error);
      toast.error('Export fehlgeschlagen');
    }
  };

  const handleMarkSick = async () => {
    if (!sickDialog.agent) return;

    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const { error } = await supabase
        .rpc('mark_agent_sick', {
          p_agent_id: sickDialog.agent.agent_id,
          p_date: dateStr,
          p_reason: sickReason || null
        });

      if (error) throw error;

      toastHook({
        title: "Erfolg",
        description: `${sickDialog.agent.agent_name} wurde als krank markiert.`
      });

      setSickDialog({ open: false });
      setSickReason('');
      fetchWorkStatus();
    } catch (error) {
      console.error('Error marking sick:', error);
      toastHook({
        title: "Fehler",
        description: "Agent konnte nicht als krank markiert werden.",
        variant: "destructive"
      });
    }
  };

  const handleUnmarkSick = async (agent: WorkStatus) => {
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const { error } = await supabase
        .rpc('unmark_agent_sick', {
          p_agent_id: agent.agent_id,
          p_date: dateStr
        });

      if (error) throw error;

      toastHook({
        title: "Erfolg",
        description: `${agent.agent_name} wurde als nicht mehr krank markiert.`
      });

      fetchWorkStatus();
    } catch (error) {
      console.error('Error unmarking sick:', error);
      toastHook({
        title: "Fehler",
        description: "Krankmeldung konnte nicht entfernt werden.",
        variant: "destructive"
      });
    }
  };

  const formatTime = (timeString: string | null) => {
    if (!timeString) return '-';
    return format(new Date(`2000-01-01T${timeString}`), 'HH:mm');
  };

  const formatTimestamp = (timestamp: string | null) => {
    if (!timestamp) return '-';
    return format(new Date(timestamp), 'HH:mm', { locale: de });
  };

  const formatHours = (hours: number) => {
    if (!hours) return '0:00';
    const h = Math.floor(Math.abs(hours));
    const m = Math.round((Math.abs(hours) - h) * 60);
    const sign = hours < 0 ? '-' : '';
    return `${sign}${h}:${m.toString().padStart(2, '0')}`;
  };

  const getStatusBadge = (status: WorkStatus) => {
    if (status.is_sick) {
      return (
        <Badge variant="destructive" className="flex items-center gap-1">
          <Heart className="h-3 w-3" />
          Krank
        </Badge>
      );
    }

    if (status.is_day_off) {
      return (
        <Badge variant="outline" className="flex items-center gap-1">
          <CalendarDays className="h-3 w-3" />
          Frei
        </Badge>
      );
    }

    const variants = {
      'working': { variant: 'default' as const, text: 'Arbeitet', color: 'text-green-600' },
      'logged_in': { variant: 'default' as const, text: 'Aktiv', color: 'text-green-600' },
      'pause_small': { variant: 'secondary' as const, text: 'Kleine Pause', color: 'text-yellow-600' },
      'paused_small': { variant: 'secondary' as const, text: 'Kleine Pause', color: 'text-yellow-600' },
      'pause_large': { variant: 'outline' as const, text: 'Große Pause', color: 'text-orange-600' },
      'paused_large': { variant: 'outline' as const, text: 'Große Pause', color: 'text-orange-600' },
      'logged_out': { variant: 'destructive' as const, text: 'Ausgestempelt', color: 'text-gray-600' },
      'finished': { variant: 'outline' as const, text: 'Beendet', color: 'text-gray-600' },
      'not_started': { variant: 'outline' as const, text: 'Nicht begonnen', color: 'text-muted-foreground' }
    };

    const config = variants[status.status as keyof typeof variants] || variants.not_started;
    return <Badge variant={config.variant}>{config.text}</Badge>;
  };

  // Calculate totals
  const totals = workStatuses.reduce((acc, status) => {
    if (!status.is_sick && !status.is_day_off) {
      acc.totalPlanned += status.planned_hours || 0;
      acc.totalActual += status.actual_hours || 0;
    }
    if (status.is_sick) acc.sickCount++;
    if (status.is_day_off) acc.dayOffCount++;
    if (status.status === 'working' || status.status === 'logged_in') acc.activeCount++;
    return acc;
  }, { totalPlanned: 0, totalActual: 0, sickCount: 0, dayOffCount: 0, activeCount: 0 });

  const totalDelta = totals.totalActual - totals.totalPlanned;
  const workingAgents = workStatuses.filter(s => !s.is_sick && !s.is_day_off).length;

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 bg-background p-4 rounded-lg" ref={dashboardRef}>
      {/* Header with Date Picker and Export */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Tagesübersicht</h2>
          <p className="text-muted-foreground">Plan vs. Ist für den ausgewählten Tag</p>
        </div>
        <div className="flex items-center gap-4">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "justify-start text-left font-normal",
                  !selectedDate && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {selectedDate ? format(selectedDate, 'dd.MM.yyyy', { locale: de }) : <span>Datum wählen</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) => date && setSelectedDate(date)}
                disabled={(date) => date > new Date() || date < new Date('2020-01-01')}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
          <Button onClick={handleExport} className="flex items-center gap-2">
            <Download className="h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-500" />
              Sollstunden
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatHours(totals.totalPlanned)}</div>
            <p className="text-xs text-muted-foreground">{format(selectedDate, 'dd.MM.yyyy', { locale: de })}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Clock className="h-4 w-4 text-green-500" />
              Iststunden
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatHours(totals.totalActual)}</div>
            <p className="text-xs text-muted-foreground">Produktive Zeit</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <TrendingUp className={`h-4 w-4 ${totalDelta >= 0 ? 'text-green-500' : 'text-red-500'}`} />
              Delta
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${totalDelta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {totalDelta >= 0 ? '+' : ''}{formatHours(totalDelta)}
            </div>
            <p className="text-xs text-muted-foreground">Differenz Ist - Soll</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Users className="h-4 w-4 text-purple-500" />
              Agenten
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totals.activeCount} / {workingAgents}</div>
            <p className="text-xs text-muted-foreground">Aktiv / Geplant</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Heart className="h-4 w-4 text-red-500" />
              Abwesend
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totals.sickCount + totals.dayOffCount}</div>
            <p className="text-xs text-muted-foreground">{totals.sickCount} Krank, {totals.dayOffCount} Frei</p>
          </CardContent>
        </Card>
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Team-Arbeitszeiten ({workStatuses.length} Agenten)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent</TableHead>
                <TableHead>Schicht</TableHead>
                <TableHead>Soll Start</TableHead>
                <TableHead>Ist Start</TableHead>
                <TableHead>Soll Ende</TableHead>
                <TableHead>Ist Ende</TableHead>
                <TableHead className="text-right">Soll</TableHead>
                <TableHead className="text-right">Ist</TableHead>
                <TableHead className="text-right">Delta</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workStatuses.map((status) => {
                const delta = (status.actual_hours || 0) - (status.planned_hours || 0);
                const hasPlannedOrActual = (status.planned_hours || 0) > 0 || (status.actual_hours || 0) > 0;
                const showDelta = !status.is_sick && !status.is_day_off && hasPlannedOrActual;
                
                return (
                  <TableRow key={status.agent_id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {status.agent_name}
                        {status.is_sick && <Heart className="h-4 w-4 text-red-500" />}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant={status.shift_type === 'Nicht_geplant' ? 'outline' : 'default'}
                        className={SHIFT_COLORS[status.shift_type as ShiftType] || ''}
                      >
                        {SHIFT_LABELS[status.shift_type as ShiftType] || status.shift_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">{formatTime(status.shift_start)}</TableCell>
                    <TableCell className="tabular-nums">{formatTimestamp(status.actual_start_time)}</TableCell>
                    <TableCell className="tabular-nums">{formatTime(status.shift_end)}</TableCell>
                    <TableCell className="tabular-nums">{formatTimestamp(status.actual_end_time)}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {status.is_sick || status.is_day_off ? '-' : formatHours(status.planned_hours)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium text-blue-600">
                      {status.actual_hours > 0 ? formatHours(status.actual_hours) : '-'}
                    </TableCell>
                    <TableCell className={`text-right tabular-nums font-semibold ${
                      showDelta ? (delta >= 0 ? 'text-green-600' : 'text-red-600') : 'text-muted-foreground'
                    }`}>
                      {showDelta ? `${delta >= 0 ? '+' : ''}${formatHours(delta)}` : '-'}
                    </TableCell>
                    <TableCell>{getStatusBadge(status)}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        {!status.is_sick && !status.is_day_off ? (
                          <Dialog 
                            open={sickDialog.open && sickDialog.agent?.agent_id === status.agent_id}
                            onOpenChange={(open) => {
                              if (open) {
                                setSickDialog({ open: true, agent: status });
                              } else {
                                setSickDialog({ open: false });
                                setSickReason('');
                              }
                            }}
                          >
                            <DialogTrigger asChild>
                              <Button variant="outline" size="sm">
                                <Heart className="h-4 w-4 mr-1" />
                                Krank
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Agent als krank markieren</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-4">
                                <p>
                                  Möchten Sie <strong>{status.agent_name}</strong> für den{' '}
                                  <strong>{format(selectedDate, 'dd.MM.yyyy', { locale: de })}</strong>{' '}
                                  als krank markieren?
                                </p>
                                <div>
                                  <Label htmlFor="sick-reason">Grund (optional)</Label>
                                  <Textarea
                                    id="sick-reason"
                                    placeholder="z.B. Grippe, Arzttermin..."
                                    value={sickReason}
                                    onChange={(e) => setSickReason(e.target.value)}
                                  />
                                </div>
                              </div>
                              <div className="flex justify-end gap-2">
                                <Button variant="outline" onClick={() => setSickDialog({ open: false })}>
                                  Abbrechen
                                </Button>
                                <Button onClick={handleMarkSick}>
                                  Als krank markieren
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        ) : status.is_sick ? (
                          <div className="flex flex-col gap-1">
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={() => handleUnmarkSick(status)}
                            >
                              <UserCheck className="h-4 w-4 mr-1" />
                              Gesund
                            </Button>
                            {status.sick_reason && (
                              <p className="text-xs text-muted-foreground">
                                Grund: {status.sick_reason}
                              </p>
                            )}
                          </div>
                        ) : (
                          <Badge variant="outline">Freier Tag</Badge>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}