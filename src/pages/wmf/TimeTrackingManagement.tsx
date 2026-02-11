import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, LayoutDashboard, Edit3, FileText, Loader2, User } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { timeTrackingService } from "@/services/timeTrackingService";
import OverviewTab from "@/components/wmf/time-management/OverviewTab";
import CorrectionsTab from "@/components/wmf/time-management/CorrectionsTab";
import AuditLogView from "@/components/time-tracking/AuditLogView";
import AgentMonthlyView from "@/components/wmf/time-management/AgentMonthlyView";
import { WorkSessionData, Anomaly, PlannedShift } from "@/components/wmf/time-management/types";

// Normalisiert Zeit zu HH:MM Format (entfernt Sekunden falls vorhanden)
const normalizeTime = (time: string): string => {
  const parts = time.split(':');
  return `${parts[0]}:${parts[1]}`;
};

export default function TimeTrackingManagement() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [project, setProject] = useState<{ name: string } | null>(null);
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [sessions, setSessions] = useState<WorkSessionData[]>([]);
  const [plannedShifts, setPlannedShifts] = useState<PlannedShift[]>([]);
  const [loading, setLoading] = useState(false);
  const [appUserId, setAppUserId] = useState<string | null>(null);
  
  // Filter state
  const [selectedAgent, setSelectedAgent] = useState<string>("all");
  const [selectedPeriod, setSelectedPeriod] = useState<string>("14");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  
  // Dialog state for missing session actions
  const [createSessionDialog, setCreateSessionDialog] = useState<{ open: boolean; anomaly: Anomaly | null }>({ open: false, anomaly: null });
  const [markAbsentDialog, setMarkAbsentDialog] = useState<{ open: boolean; anomaly: Anomaly | null }>({ open: false, anomaly: null });
  const [sessionForm, setSessionForm] = useState({ 
    start_time: "", 
    end_time: "", 
    pause_small_minutes: 0,
    pause_large_minutes: 30,
    reason: "" 
  });
  const [absenceForm, setAbsenceForm] = useState({ type: "sick", reason: "" });
  
  // Dialog fuer Tag-Bearbeitung aus Mitarbeiter-Ansicht
  const [editDayDialog, setEditDayDialog] = useState<{
    open: boolean;
    session: WorkSessionData | null;
    date: string;
    agentId: string;
    agentName: string;
  }>({ open: false, session: null, date: "", agentId: "", agentName: "" });
  const [editDayForm, setEditDayForm] = useState({
    start_time: "",
    end_time: "",
    pause_small_minutes: 0,
    pause_large_minutes: 30,
    status: "finished",
    reason: ""
  });
  const [saving, setSaving] = useState(false);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    if (projectId && user && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchInitialData();
    }
  }, [projectId, user]);

  // Reload sessions when filters change
  useEffect(() => {
    if (projectId && hasFetchedRef.current) {
      loadSessions();
    }
  }, [selectedAgent, selectedPeriod, selectedStatus]);

  const fetchInitialData = async () => {
    await Promise.all([
      fetchProject(),
      loadCurrentUserId(),
    ]);
    await loadAgents();
  };

  // Load planned shifts when agents are loaded
  useEffect(() => {
    if (agents.length > 0) {
      loadPlannedShifts();
      loadSessions();
    }
  }, [agents]);

  const loadPlannedShifts = async () => {
    if (!projectId || agents.length === 0) return;
    
    const today = new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
      .from('shift_overrides')
      .select(`
        agent_id,
        date,
        shift_start,
        shift_end,
        shift_type,
        users!shift_overrides_agent_id_fkey(name)
      `)
      .eq('date', today)
      .in('agent_id', agents.map(a => a.id));
    
    if (error) {
      console.error('Error loading planned shifts:', error);
      toast({
        title: "Fehler beim Laden",
        description: "Geplante Schichten konnten nicht geladen werden. Missing-Session-Anomalien sind deaktiviert.",
        variant: "destructive",
      });
      return;
    }
    
    if (data) {
      setPlannedShifts(data.map(s => ({
        agent_id: s.agent_id,
        agent_name: (s.users as any).name,
        date: s.date,
        shift_start: s.shift_start,
        shift_end: s.shift_end,
        shift_type: s.shift_type
      })));
    }
  };

  const fetchProject = async () => {
    if (!projectId) return;
    const { data } = await supabase
      .from('projects')
      .select('name')
      .eq('id', projectId)
      .single();
    
    if (data) setProject(data);
  };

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
    if (!projectId) return;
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

  const loadSessions = useCallback(async () => {
    if (!projectId) return;
    
    setLoading(true);
    
    try {
      const daysBack = parseInt(selectedPeriod);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);
      const startDateStr = startDate.toISOString().split('T')[0];

      let query = supabase
        .from('work_sessions')
        .select(`
          id,
          agent_id,
          project_id,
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

      // Fetch agent names separately
      const agentIds = [...new Set(sessionsData?.map(s => s.agent_id) || [])];
      const { data: usersData } = await supabase
        .from('users')
        .select('id, name')
        .in('id', agentIds);
      
      const agentMap = new Map(usersData?.map(u => [u.id, u.name]) || []);

      // Merge data
      const enrichedSessions: WorkSessionData[] = sessionsData?.map(session => ({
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
  }, [projectId, selectedAgent, selectedPeriod, selectedStatus, toast]);

  const handleUpdateSession = async (sessionId: string, updates: Record<string, any>, reason: string) => {
    if (!appUserId) {
      toast({
        title: "Fehler",
        description: "Benutzer-ID nicht gefunden",
        variant: "destructive",
      });
      return;
    }

    try {
      await timeTrackingService.updateWorkSession(sessionId, updates, reason, appUserId);
      toast({
        title: "Erfolgreich gespeichert",
        description: "Session wurde aktualisiert",
      });
      await loadSessions();
    } catch (error: any) {
      console.error('Error updating session:', error);
      toast({
        title: "Fehler beim Speichern",
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const handleApplySuggestion = async (anomaly: Anomaly) => {
    if (!anomaly.suggestion || !appUserId) return;

    const updates: Record<string, any> = {
      [anomaly.suggestion.field]: anomaly.suggestion.suggestedValue
    };

    const reason = `Automatischer Korrekturvorschlag: ${anomaly.suggestion.reason}`;

    try {
      await timeTrackingService.updateWorkSession(anomaly.session_id, updates, reason, appUserId);
      toast({
        title: "Korrektur angewendet",
        description: `${anomaly.agent_name}: ${anomaly.suggestion.reason}`,
      });
      await loadSessions();
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const handleViewAnomalyDetails = (anomaly: Anomaly) => {
    const session = sessions.find(s => s.id === anomaly.session_id);
    if (session) {
      toast({
        title: anomaly.agent_name,
        description: anomaly.description,
      });
    }
  };

  const handleCreateSession = (anomaly: Anomaly) => {
    const shift = plannedShifts.find(s => s.agent_id === anomaly.agent_id && s.date === anomaly.date);
    setSessionForm({
      start_time: shift?.shift_start ? normalizeTime(shift.shift_start) : "08:00",
      end_time: shift?.shift_end ? normalizeTime(shift.shift_end) : "16:30",
      pause_small_minutes: 0,
      pause_large_minutes: 30,
      reason: "Manuell nachgetragen - Agent hatte nicht eingestempelt"
    });
    setCreateSessionDialog({ open: true, anomaly });
  };

  const handleMarkAbsent = (anomaly: Anomaly) => {
    setAbsenceForm({ type: "sick", reason: "" });
    setMarkAbsentDialog({ open: true, anomaly });
  };

  // Handler fuer Tag-Bearbeitung aus Mitarbeiter-Ansicht
  const handleEditDay = (session: WorkSessionData | null, date: string, agentId: string, agentName: string) => {
    if (session) {
      // Bestehende Session bearbeiten
      setEditDayForm({
        start_time: session.start_time ? normalizeTime(new Date(session.start_time).toTimeString().slice(0, 5)) : "08:00",
        end_time: session.end_time ? normalizeTime(new Date(session.end_time).toTimeString().slice(0, 5)) : "16:30",
        pause_small_minutes: session.pause_small_total_minutes || 0,
        pause_large_minutes: session.pause_large_total_minutes || 30,
        status: session.status || "finished",
        reason: ""
      });
      setEditDayDialog({ open: true, session, date, agentId, agentName });
    } else {
      // Neue Session fuer diesen Tag erstellen
      setSessionForm({
        start_time: "08:00",
        end_time: "16:30",
        pause_small_minutes: 0,
        pause_large_minutes: 30,
        reason: "Manuell nachgetragen"
      });
      setCreateSessionDialog({ 
        open: true, 
        anomaly: { 
          id: `manual-${date}-${agentId}`,
          type: 'missing_session',
          severity: 'medium',
          agent_id: agentId, 
          date,
          agent_name: agentName,
          description: 'Manuell erstellt',
          session_id: '',
          suggestion: null
        } 
      });
    }
  };

  const submitEditDay = async () => {
    if (!editDayDialog.session || !appUserId) return;
    
    setSaving(true);
    try {
      const updates: Record<string, any> = {};
      
      if (editDayForm.start_time) {
        const normalizedStart = normalizeTime(editDayForm.start_time);
        updates.start_time = `${editDayDialog.date}T${normalizedStart}:00+01:00`;
      }
      if (editDayForm.end_time) {
        const normalizedEnd = normalizeTime(editDayForm.end_time);
        updates.end_time = `${editDayDialog.date}T${normalizedEnd}:00+01:00`;
      }
      updates.pause_small_total_minutes = editDayForm.pause_small_minutes;
      updates.pause_large_total_minutes = editDayForm.pause_large_minutes;
      updates.status = editDayForm.status;

      await timeTrackingService.updateWorkSession(
        editDayDialog.session.id,
        updates,
        editDayForm.reason || 'Manuelle Korrektur aus Mitarbeiter-Ansicht',
        appUserId
      );

      toast({
        title: "Session aktualisiert",
        description: `Änderungen für ${editDayDialog.agentName} am ${new Date(editDayDialog.date).toLocaleDateString('de-DE')} gespeichert.`,
      });
      
      setEditDayDialog({ open: false, session: null, date: "", agentId: "", agentName: "" });
      await loadSessions();
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const submitCreateSession = async () => {
    if (!createSessionDialog.anomaly || !appUserId || !projectId) return;
    
    setSaving(true);
    try {
      const anomaly = createSessionDialog.anomaly;
      // Zeit normalisieren bevor Sekunden hinzugefuegt werden
      const normalizedStart = normalizeTime(sessionForm.start_time);
      const normalizedEnd = normalizeTime(sessionForm.end_time);
      const startDateTime = `${anomaly.date}T${normalizedStart}:00+01:00`;
      const endDateTime = `${anomaly.date}T${normalizedEnd}:00+01:00`;
      
      const { error } = await supabase.from('work_sessions').insert({
        agent_id: anomaly.agent_id,
        project_id: projectId,
        date: anomaly.date,
        start_time: startDateTime,
        end_time: endDateTime,
        status: 'finished',
        planned_hours: plannedShifts.find(s => s.agent_id === anomaly.agent_id)?.shift_type ? 8 : 0,
        pause_small_total_minutes: sessionForm.pause_small_minutes,
        pause_large_total_minutes: sessionForm.pause_large_minutes,
      });
      
      if (error) throw error;
      
      toast({
        title: "Session erstellt",
        description: `Session fuer ${anomaly.agent_name} wurde angelegt.`,
      });
      
      setCreateSessionDialog({ open: false, anomaly: null });
      await loadSessions();
      await loadPlannedShifts();
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const submitMarkAbsent = async () => {
    if (!markAbsentDialog.anomaly || !appUserId) return;
    
    setSaving(true);
    try {
      const anomaly = markAbsentDialog.anomaly;
      
      if (absenceForm.type === 'sick') {
        const { error } = await supabase.from('sick_days').insert({
          agent_id: anomaly.agent_id,
          date: anomaly.date,
          marked_by: appUserId,
          reason: absenceForm.reason || 'Krankmeldung durch WMF',
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('absences').insert({
          user_id: anomaly.agent_id,
          project_id: projectId,
          start_date: anomaly.date,
          end_date: anomaly.date,
          type: absenceForm.type,
          marked_by: appUserId,
          comment: absenceForm.reason || `${absenceForm.type === 'vacation' ? 'Urlaub' : 'Abwesenheit'} durch WMF eingetragen`,
        });
        if (error) throw error;
      }
      
      toast({
        title: "Abwesenheit eingetragen",
        description: `${anomaly.agent_name} wurde als ${absenceForm.type === 'sick' ? 'krank' : absenceForm.type === 'vacation' ? 'im Urlaub' : 'abwesend'} markiert.`,
      });
      
      setMarkAbsentDialog({ open: false, anomaly: null });
      await loadSessions();
      await loadPlannedShifts();
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(`/wmf/project/${projectId}`)}
            className="h-10 w-10"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-2xl font-bold tracking-tight">Zeiterfassung-Management</h1>
            {project && (
              <p className="text-muted-foreground">
                Projekt: {project.name}
              </p>
            )}
          </div>
          {loading && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
        </div>

        {/* Four-Tab Structure */}
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview" className="flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden sm:inline">Übersicht</span>
            </TabsTrigger>
            <TabsTrigger value="agent-view" className="flex items-center gap-2">
              <User className="h-4 w-4" />
              <span className="hidden sm:inline">Mitarbeiter</span>
            </TabsTrigger>
            <TabsTrigger value="corrections" className="flex items-center gap-2">
              <Edit3 className="h-4 w-4" />
              <span className="hidden sm:inline">Korrekturen</span>
            </TabsTrigger>
            <TabsTrigger value="audit" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              <span className="hidden sm:inline">Audit-Trail</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <OverviewTab
              sessions={sessions}
              plannedShifts={plannedShifts}
              projectName={project?.name}
              loading={loading}
              onApplySuggestion={handleApplySuggestion}
              onViewDetails={handleViewAnomalyDetails}
              onCreateSession={handleCreateSession}
              onMarkAbsent={handleMarkAbsent}
              onRefresh={loadSessions}
            />
          </TabsContent>

          <TabsContent value="agent-view" className="space-y-6">
            <AgentMonthlyView
              agents={agents}
              projectId={projectId!}
              onEditDay={handleEditDay}
            />
          </TabsContent>

          <TabsContent value="corrections" className="space-y-6">
            <CorrectionsTab
              sessions={sessions}
              agents={agents}
              loading={loading}
              onUpdateSession={handleUpdateSession}
              onRefresh={loadSessions}
              selectedAgent={selectedAgent}
              setSelectedAgent={setSelectedAgent}
              selectedPeriod={selectedPeriod}
              setSelectedPeriod={setSelectedPeriod}
              selectedStatus={selectedStatus}
              setSelectedStatus={setSelectedStatus}
            />
          </TabsContent>

          <TabsContent value="audit" className="space-y-6">
            <AuditLogView projectId={projectId!} />
          </TabsContent>
        </Tabs>

        {/* Create Session Dialog */}
        <Dialog open={createSessionDialog.open} onOpenChange={(open) => setCreateSessionDialog({ open, anomaly: open ? createSessionDialog.anomaly : null })}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Session manuell anlegen</DialogTitle>
              <DialogDescription>
                Agent: {createSessionDialog.anomaly?.agent_name} | Datum: {createSessionDialog.anomaly?.date ? new Date(createSessionDialog.anomaly.date).toLocaleDateString('de-DE') : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Start-Zeit</Label>
                  <Input
                    type="time"
                    value={sessionForm.start_time}
                    onChange={(e) => setSessionForm({ ...sessionForm, start_time: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>End-Zeit</Label>
                  <Input
                    type="time"
                    value={sessionForm.end_time}
                    onChange={(e) => setSessionForm({ ...sessionForm, end_time: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Kleine Pausen (Minuten)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={sessionForm.pause_small_minutes}
                    onChange={(e) => setSessionForm({ ...sessionForm, pause_small_minutes: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Große Pause (Minuten)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={sessionForm.pause_large_minutes}
                    onChange={(e) => setSessionForm({ ...sessionForm, pause_large_minutes: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Grund</Label>
                <Textarea
                  value={sessionForm.reason}
                  onChange={(e) => setSessionForm({ ...sessionForm, reason: e.target.value })}
                  placeholder="Grund für die manuelle Eintragung..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateSessionDialog({ open: false, anomaly: null })}>
                Abbrechen
              </Button>
              <Button onClick={submitCreateSession} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Session erstellen
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Mark Absent Dialog */}
        <Dialog open={markAbsentDialog.open} onOpenChange={(open) => setMarkAbsentDialog({ open, anomaly: open ? markAbsentDialog.anomaly : null })}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Abwesenheit eintragen</DialogTitle>
              <DialogDescription>
                Agent: {markAbsentDialog.anomaly?.agent_name} | Datum: {markAbsentDialog.anomaly?.date ? new Date(markAbsentDialog.anomaly.date).toLocaleDateString('de-DE') : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Art der Abwesenheit</Label>
                <Select value={absenceForm.type} onValueChange={(value) => setAbsenceForm({ ...absenceForm, type: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sick">Krank</SelectItem>
                    <SelectItem value="vacation">Urlaub</SelectItem>
                    <SelectItem value="other">Sonstige Abwesenheit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Bemerkung (optional)</Label>
                <Textarea
                  value={absenceForm.reason}
                  onChange={(e) => setAbsenceForm({ ...absenceForm, reason: e.target.value })}
                  placeholder="Optionale Bemerkung..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setMarkAbsentDialog({ open: false, anomaly: null })}>
                Abbrechen
              </Button>
              <Button onClick={submitMarkAbsent} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Abwesenheit speichern
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Day Dialog */}
        <Dialog open={editDayDialog.open} onOpenChange={(open) => setEditDayDialog({ ...editDayDialog, open })}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Tag bearbeiten</DialogTitle>
              <DialogDescription>
                {editDayDialog.agentName} | {editDayDialog.date ? new Date(editDayDialog.date).toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Start-Zeit</Label>
                  <Input
                    type="time"
                    value={editDayForm.start_time}
                    onChange={(e) => setEditDayForm({ ...editDayForm, start_time: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>End-Zeit</Label>
                  <Input
                    type="time"
                    value={editDayForm.end_time}
                    onChange={(e) => setEditDayForm({ ...editDayForm, end_time: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Kleine Pausen (Minuten)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editDayForm.pause_small_minutes}
                    onChange={(e) => setEditDayForm({ ...editDayForm, pause_small_minutes: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Große Pause (Minuten)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editDayForm.pause_large_minutes}
                    onChange={(e) => setEditDayForm({ ...editDayForm, pause_large_minutes: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={editDayForm.status} onValueChange={(value) => setEditDayForm({ ...editDayForm, status: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="finished">Abgeschlossen</SelectItem>
                    <SelectItem value="working">Aktiv</SelectItem>
                    <SelectItem value="absent_no_show">Nicht erschienen</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Begründung (Pflichtfeld)</Label>
                <Textarea
                  value={editDayForm.reason}
                  onChange={(e) => setEditDayForm({ ...editDayForm, reason: e.target.value })}
                  placeholder="Grund für die Änderung..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditDayDialog({ open: false, session: null, date: "", agentId: "", agentName: "" })}>
                Abbrechen
              </Button>
              <Button onClick={submitEditDay} disabled={saving || !editDayForm.reason}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Speichern
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
