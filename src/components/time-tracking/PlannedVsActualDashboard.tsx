import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { 
  Clock, 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  Calendar,
  UserX,
  User,
  Activity
} from 'lucide-react';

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

interface PlannedVsActualDashboardProps {
  userRole: 'hr' | 'teamleader';
}

export default function PlannedVsActualDashboard({ userRole }: PlannedVsActualDashboardProps) {
  const { toast } = useToast();
  const [workStatuses, setWorkStatuses] = useState<WorkStatus[]>([]);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(true);
  const [sickDialog, setSickDialog] = useState<{ open: boolean; agent?: WorkStatus }>({ open: false });
  const [sickReason, setSickReason] = useState('');

  useEffect(() => {
    fetchWorkStatus();
  }, [selectedDate]);

  const fetchWorkStatus = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .rpc('get_team_work_status', { p_date: selectedDate });

      if (error) throw error;
      setWorkStatuses(data || []);
    } catch (error) {
      console.error('Error fetching work status:', error);
      toast({
        title: "Fehler",
        description: "Arbeitsstatus konnte nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleMarkSick = async () => {
    if (!sickDialog.agent) return;

    try {
      const { error } = await supabase.rpc('mark_agent_sick', {
        p_agent_id: sickDialog.agent.agent_id,
        p_date: selectedDate,
        p_reason: sickReason || null
      });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: `${sickDialog.agent.agent_name} wurde als krank markiert`
      });

      setSickDialog({ open: false });
      setSickReason('');
      fetchWorkStatus();
    } catch (error) {
      console.error('Error marking sick:', error);
      toast({
        title: "Fehler",
        description: "Agent konnte nicht als krank markiert werden",
        variant: "destructive"
      });
    }
  };

  const handleUnmarkSick = async (agent: WorkStatus) => {
    try {
      const { error } = await supabase.rpc('unmark_agent_sick', {
        p_agent_id: agent.agent_id,
        p_date: selectedDate
      });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: `${agent.agent_name} wurde als gesund markiert`
      });

      fetchWorkStatus();
    } catch (error) {
      console.error('Error unmarking sick:', error);
      toast({
        title: "Fehler",
        description: "Krankmeldung konnte nicht entfernt werden",
        variant: "destructive"
      });
    }
  };

  const getStatusBadge = (status: WorkStatus) => {
    if (status.is_sick) {
      return <Badge variant="destructive" className="flex items-center gap-1">
        <UserX className="h-3 w-3" />
        Krank
      </Badge>;
    }

    if (status.is_day_off) {
      return <Badge variant="outline" className="flex items-center gap-1">
        <Calendar className="h-3 w-3" />
        Frei
      </Badge>;
    }

    const now = new Date();
    const currentTime = format(now, 'HH:mm');
    const selectedDateObj = new Date(selectedDate);
    const isToday = format(selectedDateObj, 'yyyy-MM-dd') === format(now, 'yyyy-MM-dd');

    if (!isToday) {
      if (status.actual_start_time) {
        return <Badge variant="default" className="flex items-center gap-1">
          <CheckCircle className="h-3 w-3" />
          Anwesend gewesen
        </Badge>;
      } else {
        return <Badge variant="destructive" className="flex items-center gap-1">
          <XCircle className="h-3 w-3" />
          Nicht erschienen
        </Badge>;
      }
    }

    if (status.actual_start_time && !status.actual_end_time) {
      return <Badge variant="default" className="flex items-center gap-1 bg-green-500">
        <Activity className="h-3 w-3" />
        Arbeitet
      </Badge>;
    }

    if (status.actual_start_time && status.actual_end_time) {
      return <Badge variant="secondary" className="flex items-center gap-1">
        <CheckCircle className="h-3 w-3" />
        Fertig
      </Badge>;
    }

    // Check if agent should have started by now
    if (status.shift_start && currentTime > status.shift_start) {
      return <Badge variant="destructive" className="flex items-center gap-1">
        <AlertTriangle className="h-3 w-3" />
        Verspätet
      </Badge>;
    }

    return <Badge variant="outline" className="flex items-center gap-1">
      <Clock className="h-3 w-3" />
      Noch nicht gestartet
    </Badge>;
  };

  const formatTime = (timeString: string | null) => {
    if (!timeString) return '-';
    return format(new Date(timeString), 'HH:mm', { locale: de });
  };

  const formatHours = (hours: number) => {
    if (!hours) return '0:00';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}:${m.toString().padStart(2, '0')}`;
  };

  const getShiftTypeDisplay = (shiftType: string) => {
    const types = {
      'Frühschicht': 'Frühschicht (08:00-16:30)',
      'Mittelschicht': 'Mittelschicht (09:30-18:00)', 
      'Spätschicht': 'Spätschicht (11:30-20:00)',
      'frueh': 'Frühschicht (08:00-16:30)',
      'mittel': 'Mittelschicht (09:30-18:00)', 
      'spaet': 'Spätschicht (11:30-20:00)',
      'teilzeit': 'Teilzeit',
      'nicht_geplant': 'Nicht geplant'
    };
    return types[shiftType as keyof typeof types] || shiftType;
  };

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
    <div className="space-y-6">
      {/* Date Selector */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Geplant vs. Ist - Übersicht
            </CardTitle>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-auto"
            />
          </div>
        </CardHeader>
      </Card>

      {/* Work Status Table */}
      <Card>
        <CardHeader>
          <CardTitle>
            Arbeitsstatus für {format(new Date(selectedDate), 'dd.MM.yyyy', { locale: de })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent</TableHead>
                <TableHead>Schicht</TableHead>
                <TableHead>Geplant</TableHead>
                <TableHead>Ist (Start)</TableHead>
                <TableHead>Ist (Ende)</TableHead>
                <TableHead>Stunden</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workStatuses.map((status) => (
                <TableRow key={status.agent_id}>
                  <TableCell className="font-medium">{status.agent_name}</TableCell>
                  <TableCell>
                    <div className="text-sm">
                      {getShiftTypeDisplay(status.shift_type)}
                    </div>
                  </TableCell>
                  <TableCell>
                    {status.is_day_off ? (
                      <span className="text-muted-foreground">Frei</span>
                    ) : status.shift_start && status.shift_end ? (
                      <div className="text-sm">
                        <div>{status.shift_start} - {status.shift_end}</div>
                        <div className="text-muted-foreground">
                          ({formatHours(status.planned_hours)})
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Nicht geplant</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {formatTime(status.actual_start_time)}
                  </TableCell>
                  <TableCell>
                    {formatTime(status.actual_end_time)}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      <div>Ist: {formatHours(status.actual_hours)}</div>
                      <div className="text-muted-foreground">
                        Soll: {formatHours(status.planned_hours)}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {getStatusBadge(status)}
                    {status.is_sick && status.sick_reason && (
                      <div className="text-xs text-muted-foreground mt-1">
                        {status.sick_reason}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      {!status.is_sick ? (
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
                              <UserX className="h-4 w-4 mr-1" />
                              Krank
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Agent als krank markieren</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4">
                              <div>
                                <Label>Agent: {status.agent_name}</Label>
                              </div>
                              <div>
                                <Label>Datum: {format(new Date(selectedDate), 'dd.MM.yyyy', { locale: de })}</Label>
                              </div>
                              <div>
                                <Label htmlFor="reason">Grund (optional)</Label>
                                <Textarea
                                  id="reason"
                                  placeholder="Grund für Krankmeldung..."
                                  value={sickReason}
                                  onChange={(e) => setSickReason(e.target.value)}
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <Button variant="outline" onClick={() => setSickDialog({ open: false })}>
                                  Abbrechen
                                </Button>
                                <Button onClick={handleMarkSick}>
                                  Als krank markieren
                                </Button>
                              </div>
                            </div>
                          </DialogContent>
                        </Dialog>
                      ) : (
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => handleUnmarkSick(status)}
                        >
                          <User className="h-4 w-4 mr-1" />
                          Gesund
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}