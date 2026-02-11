import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import { de } from 'date-fns/locale';
import { Users, Clock, Download, Calendar } from 'lucide-react';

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
  planned_hours: number;
  delta_hours: number;
  current_pause_start?: string | null;
}

interface LiveDashboardProps {
  userRole: 'hr' | 'teamleader';
}

export default function LiveDashboard({ userRole }: LiveDashboardProps) {
  const { user } = useAuth();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('week');
  const [loading, setLoading] = useState(true);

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
      await Promise.all([fetchAgents(), fetchSessions()]);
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
        // HR can see all agents
        query = supabase
          .from('users')
          .select('id, name, email')
          .eq('role', 'AGENT');
      } else {
        // Teamleader can only see their project agents
        query = supabase
          .rpc('get_agents_for_teamleader')
          .select('agent_id, agent_name, agent_email');
      }

      const { data, error } = await query;
      if (error) throw error;

      if (userRole === 'hr') {
        setAgents(data || []);
      } else {
        // Transform teamleader data to match Agent interface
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

      // Filter by agent if not 'all'
      if (selectedAgent !== 'all') {
        query = query.eq('agent_id', selectedAgent);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Get agent names separately
      const agentIds = [...new Set((data || []).map(session => session.agent_id))];
      const { data: agentData } = await supabase
        .from('users')
        .select('id, name')
        .in('id', agentIds);

      const agentNameMap = (agentData || []).reduce((acc, agent) => {
        acc[agent.id] = agent.name;
        return acc;
      }, {} as Record<string, string>);

      // Transform data to include agent name
      const transformedData = (data || []).map(session => ({
        ...session,
        agent_name: agentNameMap[session.agent_id] || 'Unknown'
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

  const generatePDFReport = async () => {
    // This would implement PDF generation
    // For now, we'll just download as CSV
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
      'Brutto Stunden',
      'Netto Stunden',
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
      formatHours(session.gross_hours),
      formatHours(session.net_hours),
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
    return sessions.reduce((total, session) => total + (session.net_hours || 0), 0);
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
            <CardTitle className="text-sm font-medium">Gesamtstunden</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatHours(getTotalHours())}</div>
            <p className="text-xs text-muted-foreground">
              {selectedPeriod === 'week' ? 'Diese Woche' : 'Dieser Monat'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Controls */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Arbeitszeit Live-Dashboard
            </CardTitle>
            <Button onClick={generatePDFReport} className="flex items-center gap-2">
              <Download className="h-4 w-4" />
              Report exportieren
            </Button>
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
                  <TableHead>Brutto</TableHead>
                  <TableHead>Netto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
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
                      <TableCell>{formatHours(session.gross_hours)}</TableCell>
                      <TableCell>{formatHours(session.net_hours)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}