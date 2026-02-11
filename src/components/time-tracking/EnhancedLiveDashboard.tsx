import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import { de } from 'date-fns/locale';
import { Users, Clock, Download, Calendar, Edit, Trash2, AlertTriangle, UserX } from 'lucide-react';
import PlannedVsActualDashboard from './PlannedVsActualDashboard';

interface Agent {
  id: string;
  name: string;
  email: string;
}

interface WorkSession {
  id: string;
  agent_id: string;
  agent_name: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  status: string;
  gross_hours: number;
  net_hours: number;
  productive_hours: number;
  planned_hours: number;
  delta_hours: number;
  // Neue JSONB Felder
  small_pauses: any[];
  large_pauses: any[];
  // Alte Felder für Rückwärtskompatibilität
  pause_small_start?: string | null;
  pause_small_end?: string | null;
  pause_large_start?: string | null;
  pause_large_end?: string | null;
  pause_small_total_minutes?: number;
  pause_large_total_minutes?: number;
  current_pause_start?: string | null;
}

interface EditingSession {
  id: string;
  start_time: string;
  end_time: string;
  pause_small_start: string;
  pause_small_end: string;
  pause_large_start: string;
  pause_large_end: string;
}

export default function EnhancedLiveDashboard({ userRole }: { userRole: 'hr' | 'teamleader' }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('week');
  const [loading, setLoading] = useState(true);
  const [editingSession, setEditingSession] = useState<EditingSession | null>(null);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showPlannedView, setShowPlannedView] = useState(false);
  const [weeklyProductivity, setWeeklyProductivity] = useState({ planned: 0, actual: 0, delta: 0 });

  useEffect(() => {
    if (user) {
      fetchData();
      // Set up real-time updates
      const channel = supabase
        .channel('work-sessions-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'work_sessions'
          },
          () => {
            fetchData();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [user, userRole]);

  const fetchData = async () => {
    setLoading(true);
    try {
      await Promise.all([fetchAgents(), fetchSessions(), fetchWeeklyProductivity()]);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAgents = async () => {
    try {
      let query;
      
      if (userRole === 'hr') {
        query = supabase
          .from('users')
          .select('id, name, email')
          .eq('role', 'AGENT');
      } else {
        query = supabase
          .rpc('get_agents_for_teamleader')
          .select('agent_id, agent_name, agent_email');
      }

      const { data, error } = await query;
      if (error) throw error;

      if (userRole === 'hr') {
        setAgents(data || []);
      } else {
        const transformedData = (data || []).map((item: any) => ({
          id: item.agent_id,
          name: item.agent_name,
          email: item.agent_email
        }));
        setAgents(transformedData);
      }
    } catch (error) {
      console.error('Error fetching agents:', error);
    }
  };

  const fetchSessions = async () => {
    try {
      let query = supabase
        .from('work_sessions')
        .select('*')
        .order('date', { ascending: false })
        .order('start_time', { ascending: false });

      // Filter by period
      const now = new Date();
      let startDate, endDate;

      switch (selectedPeriod) {
        case 'week':
          startDate = startOfWeek(now, { weekStartsOn: 1 });
          endDate = endOfWeek(now, { weekStartsOn: 1 });
          break;
        case 'month':
          startDate = startOfMonth(now);
          endDate = endOfMonth(now);
          break;
        default:
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          endDate = now;
      }

      query = query
        .gte('date', format(startDate, 'yyyy-MM-dd'))
        .lte('date', format(endDate, 'yyyy-MM-dd'));

      if (selectedAgent !== 'all') {
        query = query.eq('agent_id', selectedAgent);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Get agent names from agents state instead of separate query
      const agentNameMap = agents.reduce((acc, agent) => {
        acc[agent.id] = agent.name;
        return acc;
      }, {} as Record<string, string>);

      const transformedData = (data || []).map(session => ({
        ...session,
        agent_name: agentNameMap[session.agent_id] || 'Unbekannt'
      }));

      setSessions(transformedData as any);
    } catch (error) {
      console.error('Error fetching sessions:', error);
    }
  };

  useEffect(() => {
    if (user) {
      fetchSessions();
    }
  }, [selectedAgent, selectedPeriod, user]);

  const handleEditSession = (session: WorkSession) => {
    // Calculate pause times from JSONB arrays for display
    const firstSmallPause = (session.small_pauses && session.small_pauses[0]) as any;
    const firstLargePause = (session.large_pauses && session.large_pauses[0]) as any;
    
    setEditingSession({
      id: session.id,
      start_time: session.start_time ? format(new Date(session.start_time), 'HH:mm') : '',
      end_time: session.end_time ? format(new Date(session.end_time), 'HH:mm') : '',
      pause_small_start: firstSmallPause?.start ? format(new Date(firstSmallPause.start), 'HH:mm') : '',
      pause_small_end: firstSmallPause?.end ? format(new Date(firstSmallPause.end), 'HH:mm') : '',
      pause_large_start: firstLargePause?.start ? format(new Date(firstLargePause.start), 'HH:mm') : '',
      pause_large_end: firstLargePause?.end ? format(new Date(firstLargePause.end), 'HH:mm') : '',
    });
    setShowEditDialog(true);
  };

  const handleSaveEdit = async () => {
    if (!editingSession || !user) return;

    try {
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!userData) throw new Error('User not found');

      const sessionDate = sessions.find(s => s.id === editingSession.id)?.date;
      if (!sessionDate) throw new Error('Session date not found');

      // Convert times to full timestamps
      const toTimestamp = (time: string) => {
        if (!time) return null;
        return new Date(`${sessionDate}T${time}:00`).toISOString();
      };

      const { data, error } = await supabase.rpc('update_work_session_with_audit', {
        p_session_id: editingSession.id,
        p_teamleader_id: userData.id,
        p_start_time: toTimestamp(editingSession.start_time),
        p_end_time: toTimestamp(editingSession.end_time),
        p_pause_small_start: toTimestamp(editingSession.pause_small_start),
        p_pause_small_end: toTimestamp(editingSession.pause_small_end),
        p_pause_large_start: toTimestamp(editingSession.pause_large_start),
        p_pause_large_end: toTimestamp(editingSession.pause_large_end),
      });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Arbeitszeit wurde erfolgreich aktualisiert."
      });

      setShowEditDialog(false);
      setEditingSession(null);
      fetchSessions();
    } catch (error) {
      console.error('Error updating session:', error);
      toast({
        title: "Fehler",
        description: "Arbeitszeit konnte nicht aktualisiert werden.",
        variant: "destructive"
      });
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!user) return;

    try {
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!userData) throw new Error('User not found');

      const { data, error } = await supabase.rpc('delete_work_session_with_audit', {
        p_session_id: sessionId,
        p_teamleader_id: userData.id
      });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Arbeitszeit wurde erfolgreich gelöscht."
      });

      fetchSessions();
    } catch (error) {
      console.error('Error deleting session:', error);
      toast({
        title: "Fehler",
        description: "Arbeitszeit konnte nicht gelöscht werden.",
        variant: "destructive"
      });
    }
  };

  const getCurrentStatus = (session: WorkSession) => {
    const isToday = format(new Date(session.date), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');
    
    if (!isToday || !session.start_time || session.end_time) {
      return 'logged_out';
    }
    
    return session.status;
  };

  const getStatusBadge = (status: string) => {
    const variants = {
      'working': { variant: 'default' as const, text: 'Arbeitet', color: 'bg-green-500' },
      'pause_small': { variant: 'secondary' as const, text: 'Kleine Pause', color: 'bg-yellow-500' },
      'pause_large': { variant: 'outline' as const, text: 'Große Pause', color: 'bg-orange-500' },
      'logged_out': { variant: 'destructive' as const, text: 'Ausgestempelt', color: 'bg-gray-500' }
    };

    const config = variants[status as keyof typeof variants] || variants.logged_out;
    return (
      <div className="flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${config.color}`}></div>
        <Badge variant={config.variant}>{config.text}</Badge>
      </div>
    );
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

  // Helper to calculate pause minutes from JSONB arrays
  const calculatePauseMinutes = (pauses: any[]): number => {
    if (!pauses || !Array.isArray(pauses)) return 0;
    return pauses.reduce((total, pause) => {
      const start = new Date(pause.start);
      const end = new Date(pause.end);
      return total + (end.getTime() - start.getTime()) / (1000 * 60);
    }, 0);
  };

  const calculateProductiveHours = (session: WorkSession) => {
    // Nutze zentrale DB-Berechnung
    return session.productive_hours || 0;
  };

  const formatMinutesToHours = (minutes: number) => {
    if (!minutes) return '0:00';
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}:${mins.toString().padStart(2, '0')}`;
  };

  const generatePDFReport = async () => {
    const csvContent = generateCSVContent();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `arbeitszeit-report-${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generateCSVContent = () => {
    const headers = [
      'Agent',
      'Datum',
      'Beginn',
      'Ende',
      'Status',
      'Sollstunden',
      'Brutto Stunden',
      'Netto Stunden',
      'Produktivitätsstunden',
      'Kleine Pause Start',
      'Kleine Pause Ende',
      'Große Pause Start',
      'Große Pause Ende'
    ];

    const rows = sessions.map(session => [
      session.agent_name,
      format(new Date(session.date), 'dd.MM.yyyy'),
      formatTime(session.start_time),
      formatTime(session.end_time),
      session.status,
      formatHours(session.planned_hours),
      formatHours(session.gross_hours),
      formatHours(session.net_hours),
      formatHours(calculateProductiveHours(session)),
      formatTime(session.pause_small_start),
      formatTime(session.pause_small_end),
      formatTime(session.pause_large_start),
      formatTime(session.pause_large_end)
    ]);

    return [headers, ...rows].map(row => row.join(',')).join('\n');
  };

  const getActiveAgents = () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    return sessions.filter(session => 
      format(new Date(session.date), 'yyyy-MM-dd') === today &&
      session.start_time &&
      !session.end_time
    ).length;
  };

  const getTotalHours = () => {
    return {
      planned: sessions.reduce((total, session) => total + (session.planned_hours || 0), 0),
      actual: sessions.reduce((total, session) => total + (session.net_hours || 0), 0),
      delta: sessions.reduce((total, session) => total + (session.delta_hours || 0), 0)
    };
  };

  const getDeltaColor = (delta: number) => {
    if (delta > 0) return 'text-green-600';
    if (delta < 0) return 'text-red-600';
    return 'text-muted-foreground';
  };

  const getDeltaIcon = (delta: number) => {
    if (delta > 0) return '+';
    if (delta < 0) return '';
    return '±';
  };

  const fetchWeeklyProductivity = async () => {
    try {
      const now = new Date();
      const startDate = startOfWeek(now, { weekStartsOn: 1 });
      const endDate = endOfWeek(now, { weekStartsOn: 1 });
      
      // Get weekly schedules for current week
      const { data: schedules, error: schedulesError } = await supabase
        .from('weekly_schedules')
        .select('agent_id, shift_type, day_off')
        .gte('week_start', format(startDate, 'yyyy-MM-dd'))
        .lte('week_start', format(endDate, 'yyyy-MM-dd'));

      if (schedulesError) throw schedulesError;

      // Get work sessions for current week
      const { data: workSessions, error: sessionsError } = await supabase
        .from('work_sessions')
        .select('agent_id, gross_hours, date')
        .gte('date', format(startDate, 'yyyy-MM-dd'))
        .lte('date', format(endDate, 'yyyy-MM-dd'));

      if (sessionsError) throw sessionsError;

      // Calculate planned productive hours from schedules
      let totalPlannedProductiveHours = 0;
      (schedules || []).forEach(schedule => {
        // Get shift hours based on type
        let shiftHours = 8; // default
        switch (schedule.shift_type) {
          case 'Frühschicht':
          case 'Mittelschicht':
          case 'Spätschicht':
          case 'frueh':
          case 'mittel':
          case 'spaet':
            shiftHours = 8.5;
            break;
          case 'teilzeit':
            shiftHours = 6;
            break;
        }
        
        // Fixed pause calculation: 30min große Pause + 30min kleine Pause = 1 Stunde
        const pauseHours = 1; // 30min + 30min = 60min = 1 Stunde
        
        // Productive hours = shift hours - fixed pauses, for 5 working days (excluding day_off)
        const productiveHoursPerDay = Math.max(0, shiftHours - pauseHours);
        totalPlannedProductiveHours += productiveHoursPerDay * 5; // 5 working days
      });

      // Calculate actual productive hours from work sessions
      let totalActualProductiveHours = 0;
      (workSessions || []).forEach(session => {
        const grossHours = session.gross_hours || 0;
        
        // Fixed pause calculation: 30min große Pause + 30min kleine Pause = 1 Stunde
        const pauseHours = 1; // 30min + 30min = 60min = 1 Stunde
        
        // Productive hours = gross hours - fixed pauses
        const productiveHours = Math.max(0, grossHours - pauseHours);
        totalActualProductiveHours += productiveHours;
      });

      const delta = totalActualProductiveHours - totalPlannedProductiveHours;
      
      setWeeklyProductivity({
        planned: totalPlannedProductiveHours,
        actual: totalActualProductiveHours,
        delta: delta
      });
    } catch (error) {
      console.error('Error fetching weekly productivity:', error);
    }
  };

  const totalHours = getTotalHours();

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

  if (showPlannedView) {
    return <PlannedVsActualDashboard userRole={userRole} />;
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Aktive Agenten</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{getActiveAgents()}</div>
            <p className="text-xs text-muted-foreground">
              Derzeit eingestempelt
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Gesamt Agenten</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{agents.length}</div>
            <p className="text-xs text-muted-foreground">
              In {userRole === 'hr' ? 'allen Projekten' : 'Ihrem Projekt'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Wöchentliche Produktivität</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${getDeltaColor(weeklyProductivity.delta)}`}>
              {getDeltaIcon(weeklyProductivity.delta)}{formatHours(Math.abs(weeklyProductivity.delta))}
            </div>
            <p className="text-xs text-muted-foreground">
              {weeklyProductivity.delta >= 0 ? 'Plus Produktivstunden' : 'Minus Produktivstunden'}
            </p>
            <div className="text-sm text-muted-foreground mt-1">
              Soll: {formatHours(weeklyProductivity.planned)} | Ist: {formatHours(weeklyProductivity.actual)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Controls */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Arbeitszeit Management Dashboard
            </CardTitle>
            <div className="flex gap-2">
              <Button 
                onClick={() => setShowPlannedView(!showPlannedView)}
                variant="outline"
                className="flex items-center gap-2"
              >
                <UserX className="h-4 w-4" />
                Plan vs. Ist
              </Button>
              <Button onClick={generatePDFReport} className="flex items-center gap-2">
                <Download className="h-4 w-4" />
                Report exportieren
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 mb-4">
            <Select value={selectedAgent} onValueChange={setSelectedAgent}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Agent auswählen" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Alle Agenten</SelectItem>
                {agents.map((agent) => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Zeitraum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week">Diese Woche</SelectItem>
                <SelectItem value="month">Dieser Monat</SelectItem>
                <SelectItem value="all">Alle</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead>Datum</TableHead>
                  <TableHead>Beginn</TableHead>
                  <TableHead>Ende</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Soll</TableHead>
                  <TableHead>Ist</TableHead>
                  <TableHead>Produktivität</TableHead>
                  <TableHead>Pause Klein</TableHead>
                  <TableHead>Pause Groß</TableHead>
                  <TableHead>Differenz</TableHead>
                  <TableHead>Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center text-muted-foreground">
                      Keine Arbeitssitzungen gefunden
                    </TableCell>
                  </TableRow>
                ) : (
                  sessions.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell className="font-medium">{session.agent_name}</TableCell>
                      <TableCell>
                        {format(new Date(session.date), 'dd.MM.yyyy', { locale: de })}
                      </TableCell>
                      <TableCell>{formatTime(session.start_time)}</TableCell>
                      <TableCell>{formatTime(session.end_time)}</TableCell>
                      <TableCell>{getStatusBadge(getCurrentStatus(session))}</TableCell>
                      <TableCell>{formatHours(session.planned_hours)}</TableCell>
                      <TableCell>{formatHours(session.net_hours)}</TableCell>
                      <TableCell className="font-medium text-blue-600">
                        {formatHours(calculateProductiveHours(session))}
                      </TableCell>
                      <TableCell>
                        {formatMinutesToHours(calculatePauseMinutes(session.small_pauses))}
                      </TableCell>
                      <TableCell>
                        {formatMinutesToHours(calculatePauseMinutes(session.large_pauses))}
                      </TableCell>
                      <TableCell>
                        <span className={`font-medium ${getDeltaColor(session.delta_hours)}`}>
                          {getDeltaIcon(session.delta_hours)}{formatHours(Math.abs(session.delta_hours))}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEditSession(session)}
                            className="h-8 w-8 p-0"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeleteSession(session.id)}
                            className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit className="h-5 w-5" />
              Arbeitszeit bearbeiten
            </DialogTitle>
          </DialogHeader>
          {editingSession && (
            <div className="grid gap-4 py-4">
              <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 p-3 rounded-lg border border-amber-200">
                <AlertTriangle className="h-4 w-4" />
                <span>Alle Änderungen werden im Audit-Log protokolliert</span>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="start_time">Beginn</Label>
                  <Input
                    id="start_time"
                    type="time"
                    value={editingSession.start_time}
                    onChange={(e) => setEditingSession({ ...editingSession, start_time: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="end_time">Ende</Label>
                  <Input
                    id="end_time"
                    type="time"
                    value={editingSession.end_time}
                    onChange={(e) => setEditingSession({ ...editingSession, end_time: e.target.value })}
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="pause_small_start">Kleine Pause Start</Label>
                  <Input
                    id="pause_small_start"
                    type="time"
                    value={editingSession.pause_small_start}
                    onChange={(e) => setEditingSession({ ...editingSession, pause_small_start: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="pause_small_end">Kleine Pause Ende</Label>
                  <Input
                    id="pause_small_end"
                    type="time"
                    value={editingSession.pause_small_end}
                    onChange={(e) => setEditingSession({ ...editingSession, pause_small_end: e.target.value })}
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="pause_large_start">Große Pause Start</Label>
                  <Input
                    id="pause_large_start"
                    type="time"
                    value={editingSession.pause_large_start}
                    onChange={(e) => setEditingSession({ ...editingSession, pause_large_start: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="pause_large_end">Große Pause Ende</Label>
                  <Input
                    id="pause_large_end"
                    type="time"
                    value={editingSession.pause_large_end}
                    onChange={(e) => setEditingSession({ ...editingSession, pause_large_end: e.target.value })}
                  />
                </div>
              </div>
              
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setShowEditDialog(false)}>
                  Abbrechen
                </Button>
                <Button onClick={handleSaveEdit}>
                  Speichern
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}