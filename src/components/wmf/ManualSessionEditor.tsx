import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { timeTrackingService } from "@/services/timeTrackingService";
import { Loader2, Pencil, AlertTriangle } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { formatBerlinTime, combineDateTimeBerlin } from "@/lib/utils/dateUtils";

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
  planned_hours: number;
  delta_hours: number;
  pause_small_total_minutes: number;
  pause_large_total_minutes: number;
}

export default function ManualSessionEditor({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string>("all");
  const [selectedPeriod, setSelectedPeriod] = useState<string>("7");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editSession, setEditSession] = useState<WorkSession | null>(null);
  const [editForm, setEditForm] = useState({
    start_time: "",
    end_time: "",
    end_time_null: false,
    status: "",
    pause_small_total_minutes: 0,
    pause_large_total_minutes: 0,
    reason: ""
  });
  const [saving, setSaving] = useState(false);
  const [appUserId, setAppUserId] = useState<string | null>(null);

  useEffect(() => {
    loadAgents();
    loadCurrentUserId();
  }, [projectId]);

  const loadCurrentUserId = async () => {
    if (!user?.id) return;
    const { data } = await supabase
      .from('users')
      .select('id')
      .eq('auth_user_id', user.id)
      .single();
    
    if (data) {
      setAppUserId(data.id);
    }
  };

  const loadAgents = async () => {
    const { data } = await supabase
      .from('project_agents')
      .select(`
        agent_id,
        users!inner(id, name)
      `)
      .eq('project_id', projectId);

    if (data) {
      const agentList = data.map(pa => ({
        id: (pa.users as any).id,
        name: (pa.users as any).name
      }));
      setAgents(agentList);
    }
  };

  const loadSessions = async () => {
    setLoading(true);
    
    try {
      const daysBack = parseInt(selectedPeriod);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);
      const startDateStr = startDate.toISOString().split('T')[0];

      // 1. Load sessions without JOIN to avoid schema cache errors
      let query = supabase
        .from('work_sessions')
        .select(`
          id,
          agent_id,
          date,
          start_time,
          end_time,
          status,
          gross_hours,
          net_hours,
          planned_hours,
          delta_hours,
          pause_small_total_minutes,
          pause_large_total_minutes
        `)
        .eq('project_id', projectId)
        .gte('date', startDateStr)
        .order('date', { ascending: false });

      if (selectedAgent !== 'all') {
        query = query.eq('agent_id', selectedAgent);
      }

      if (selectedStatus !== 'all') {
        query = query.eq('status', selectedStatus);
      }

      const { data: sessionsData, error } = await query;
      
      if (error) throw error;

      // 2. Fetch agent names separately
      const agentIds = [...new Set(sessionsData?.map(s => s.agent_id) || [])];
      const { data: usersData } = await supabase
        .from('users')
        .select('id, name')
        .in('id', agentIds);
      
      const agentMap = new Map(usersData?.map(u => [u.id, u.name]) || []);

      // 3. Merge data in frontend
      const enrichedSessions = sessionsData?.map(session => ({
        ...session,
        agent_name: agentMap.get(session.agent_id) || 'Unbekannt'
      })) || [];

      setSessions(enrichedSessions);
    } catch (error: any) {
      console.error('Error loading sessions:', error);
      toast({
        title: "Fehler beim Laden",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const openEditDialog = (session: WorkSession) => {
    setEditSession(session);
    setEditForm({
      start_time: session.start_time || "",
      end_time: session.end_time || "",
      end_time_null: !session.end_time,
      status: session.status,
      pause_small_total_minutes: session.pause_small_total_minutes || 0,
      pause_large_total_minutes: session.pause_large_total_minutes || 0,
      reason: ""
    });
    setEditDialogOpen(true);
  };

  const extractTime = (datetime: string | null): string => {
    return formatBerlinTime(datetime);
  };

  const combineDateTime = (date: string, time: string): string => {
    return combineDateTimeBerlin(date, time);
  };

  const saveChanges = async () => {
    if (!editSession || !user) return;

    if (editForm.reason.length < 10) {
      toast({
        title: "Begründung erforderlich",
        description: "Bitte geben Sie eine ausführliche Begründung an (mind. 10 Zeichen)",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);

    try {
      const updates: any = {
        status: editForm.status,
        pause_small_total_minutes: editForm.pause_small_total_minutes,
        pause_large_total_minutes: editForm.pause_large_total_minutes
      };

      if (editForm.start_time) {
        updates.start_time = combineDateTime(editSession.date, extractTime(editForm.start_time) || editForm.start_time);
      }

      if (editForm.end_time_null) {
        updates.end_time = null;
      } else if (editForm.end_time) {
        updates.end_time = combineDateTime(editSession.date, extractTime(editForm.end_time) || editForm.end_time);
      }

      if (updates.end_time && updates.start_time) {
        const start = new Date(updates.start_time);
        const end = new Date(updates.end_time);
        if (end <= start) {
          toast({
            title: "Ungültige Zeit",
            description: "End-Zeit muss nach Start-Zeit liegen",
            variant: "destructive",
          });
          setSaving(false);
          return;
        }
      }

      if (!appUserId) {
        toast({
          title: "Fehler",
          description: "Benutzer-ID nicht gefunden",
          variant: "destructive",
        });
        setSaving(false);
        return;
      }

      await timeTrackingService.updateWorkSession(
        editSession.id,
        updates,
        editForm.reason,
        appUserId
      );

      toast({
        title: "Erfolgreich gespeichert",
        description: "Session wurde aktualisiert",
      });

      setEditDialogOpen(false);
      loadSessions();
    } catch (error: any) {
      console.error('Error saving session:', error);
      toast({
        title: "Fehler beim Speichern",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, any> = {
      logged_in: "default",
      small_pause: "secondary",
      large_pause: "secondary",
      finished: "outline",
      logged_out: "outline"
    };

    return <Badge variant={variants[status] || "default"}>{status}</Badge>;
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Filter</CardTitle>
          <CardDescription>Wählen Sie die Sessions aus, die Sie bearbeiten möchten</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Agent</Label>
              <Select value={selectedAgent} onValueChange={setSelectedAgent}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle Agenten</SelectItem>
                  {agents.map(agent => (
                    <SelectItem key={agent.id} value={agent.id}>
                      {agent.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Zeitraum</Label>
              <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">Letzte 7 Tage</SelectItem>
                  <SelectItem value="14">Letzte 14 Tage</SelectItem>
                  <SelectItem value="30">Letzte 30 Tage</SelectItem>
                  <SelectItem value="60">Letzte 60 Tage</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle Status</SelectItem>
                  <SelectItem value="logged_in">Eingeloggt</SelectItem>
                  <SelectItem value="small_pause">Kleine Pause</SelectItem>
                  <SelectItem value="large_pause">Große Pause</SelectItem>
                  <SelectItem value="finished">Beendet</SelectItem>
                  <SelectItem value="logged_out">Ausgeloggt</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button onClick={loadSessions} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Laden
          </Button>
        </CardContent>
      </Card>

      {sessions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{sessions.length} Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead>Datum</TableHead>
                  <TableHead>Start</TableHead>
                  <TableHead>Ende</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Brutto</TableHead>
                  <TableHead>Netto</TableHead>
                  <TableHead>Delta</TableHead>
                  <TableHead>Aktionen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((session) => (
                  <TableRow key={session.id}>
                    <TableCell className="font-medium">{session.agent_name}</TableCell>
                    <TableCell>{new Date(session.date).toLocaleDateString('de-DE')}</TableCell>
                    <TableCell>{session.start_time ? new Date(session.start_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '-'}</TableCell>
                    <TableCell>{session.end_time ? new Date(session.end_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '-'}</TableCell>
                    <TableCell>{getStatusBadge(session.status)}</TableCell>
                    <TableCell>{session.gross_hours?.toFixed(1)}h</TableCell>
                    <TableCell>{session.net_hours?.toFixed(1)}h</TableCell>
                    <TableCell className={session.delta_hours < 0 ? "text-red-600" : "text-green-600"}>
                      {session.delta_hours > 0 ? '+' : ''}{session.delta_hours?.toFixed(1)}h
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => openEditDialog(session)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Session bearbeiten</DialogTitle>
            <DialogDescription>
              Agent: {editSession?.agent_name} | Datum: {editSession?.date ? new Date(editSession.date).toLocaleDateString('de-DE') : ''}
            </DialogDescription>
          </DialogHeader>

          {editSession && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Start-Zeit</Label>
                  <Input
                    type="time"
                    value={extractTime(editForm.start_time)}
                    onChange={(e) => setEditForm({ ...editForm, start_time: combineDateTime(editSession.date, e.target.value) })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>End-Zeit</Label>
                  <Input
                    type="time"
                    value={extractTime(editForm.end_time)}
                    onChange={(e) => setEditForm({ ...editForm, end_time: combineDateTime(editSession.date, e.target.value), end_time_null: false })}
                    disabled={editForm.end_time_null}
                  />
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="endTimeNull"
                      checked={editForm.end_time_null}
                      onCheckedChange={(checked) => setEditForm({ ...editForm, end_time_null: checked as boolean })}
                    />
                    <label htmlFor="endTimeNull" className="text-sm">Noch aktiv (kein End-Zeit)</label>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={editForm.status} onValueChange={(value) => setEditForm({ ...editForm, status: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="logged_in">Eingeloggt</SelectItem>
                    <SelectItem value="small_pause">Kleine Pause</SelectItem>
                    <SelectItem value="large_pause">Große Pause</SelectItem>
                    <SelectItem value="finished">Beendet</SelectItem>
                    <SelectItem value="logged_out">Ausgeloggt</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Kleine Pausen (Minuten)</Label>
                  <Input
                    type="number"
                    value={editForm.pause_small_total_minutes}
                    onChange={(e) => setEditForm({ ...editForm, pause_small_total_minutes: parseInt(e.target.value) || 0 })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Große Pausen (Minuten)</Label>
                  <Input
                    type="number"
                    value={editForm.pause_large_total_minutes}
                    onChange={(e) => setEditForm({ ...editForm, pause_large_total_minutes: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Begründung (Pflicht) *</Label>
                <Textarea
                  placeholder="Warum wird diese Session geändert?"
                  value={editForm.reason}
                  onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                  rows={3}
                />
              </div>

              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Diese Änderung wird im Audit-Log protokolliert und kann von HR eingesehen werden.
                </AlertDescription>
              </Alert>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
              Abbrechen
            </Button>
            <Button onClick={saveChanges} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
