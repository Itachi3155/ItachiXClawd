import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Download, Loader2, AlertTriangle, Pencil, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { WorkSessionData, detectAnomalies, Anomaly, SEVERITY_CONFIG } from "./types";
import { formatBerlinTime, combineDateTimeBerlin } from "@/lib/utils/dateUtils";

interface CorrectionsTabProps {
  sessions: WorkSessionData[];
  agents: { id: string; name: string }[];
  loading?: boolean;
  onUpdateSession: (sessionId: string, updates: Record<string, any>, reason: string) => Promise<void>;
  onRefresh: () => void;
  selectedAgent: string;
  setSelectedAgent: (value: string) => void;
  selectedPeriod: string;
  setSelectedPeriod: (value: string) => void;
  selectedStatus: string;
  setSelectedStatus: (value: string) => void;
}

export default function CorrectionsTab({
  sessions,
  agents,
  loading,
  onUpdateSession,
  onRefresh,
  selectedAgent,
  setSelectedAgent,
  selectedPeriod,
  setSelectedPeriod,
  selectedStatus,
  setSelectedStatus,
}: CorrectionsTabProps) {
  const [showOnlyAnomalies, setShowOnlyAnomalies] = useState(false);
  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(new Set());
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editSession, setEditSession] = useState<WorkSessionData | null>(null);
  const [editForm, setEditForm] = useState({
    start_time: "",
    end_time: "",
    end_time_null: false,
    status: "",
    pause_small_total_minutes: 0,
    pause_large_total_minutes: 0,
    reason: "",
  });
  const [saving, setSaving] = useState(false);

  const anomalies = detectAnomalies(sessions);
  const anomalySessionIds = new Set(anomalies.map(a => a.session_id));

  const filteredSessions = showOnlyAnomalies
    ? sessions.filter(s => anomalySessionIds.has(s.id))
    : sessions;

  const getSessionAnomalies = (sessionId: string): Anomaly[] => {
    return anomalies.filter(a => a.session_id === sessionId);
  };

  const getRowHighlightClass = (session: WorkSessionData): string => {
    const sessionAnomalies = getSessionAnomalies(session.id);
    if (sessionAnomalies.length === 0) return "";
    
    const highestSeverity = sessionAnomalies.reduce((highest, a) => {
      const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return severityOrder[a.severity] < severityOrder[highest] ? a.severity : highest;
    }, sessionAnomalies[0].severity);

    return SEVERITY_CONFIG[highestSeverity].bgClassName;
  };

  const toggleSelectAll = () => {
    if (selectedSessions.size === filteredSessions.length) {
      setSelectedSessions(new Set());
    } else {
      setSelectedSessions(new Set(filteredSessions.map(s => s.id)));
    }
  };

  const toggleSession = (sessionId: string) => {
    const newSet = new Set(selectedSessions);
    if (newSet.has(sessionId)) {
      newSet.delete(sessionId);
    } else {
      newSet.add(sessionId);
    }
    setSelectedSessions(newSet);
  };

  const openEditDialog = (session: WorkSessionData) => {
    setEditSession(session);
    setEditForm({
      start_time: session.start_time || "",
      end_time: session.end_time || "",
      end_time_null: !session.end_time,
      status: session.status,
      pause_small_total_minutes: session.pause_small_total_minutes || 0,
      pause_large_total_minutes: session.pause_large_total_minutes || 0,
      reason: "",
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
    if (!editSession) return;

    if (editForm.reason.length < 10) {
      return;
    }

    setSaving(true);

    try {
      const updates: Record<string, any> = {
        status: editForm.status,
        pause_small_total_minutes: editForm.pause_small_total_minutes,
        pause_large_total_minutes: editForm.pause_large_total_minutes,
      };

      if (editForm.start_time) {
        const timeOnly = extractTime(editForm.start_time) || editForm.start_time;
        updates.start_time = combineDateTime(editSession.date, timeOnly);
      }

      if (editForm.end_time_null) {
        updates.end_time = null;
      } else if (editForm.end_time) {
        const timeOnly = extractTime(editForm.end_time) || editForm.end_time;
        updates.end_time = combineDateTime(editSession.date, timeOnly);
      }

      await onUpdateSession(editSession.id, updates, editForm.reason);
      setEditDialogOpen(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const exportToCsv = () => {
    const headers = ["Agent", "Datum", "Start", "Ende", "Status", "Brutto", "Netto", "Soll", "Delta"];
    const rows = filteredSessions.map(s => [
      s.agent_name,
      new Date(s.date).toLocaleDateString('de-DE'),
      s.start_time ? new Date(s.start_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '-',
      s.end_time ? new Date(s.end_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '-',
      s.status,
      s.gross_hours?.toFixed(1) || '0',
      s.net_hours?.toFixed(1) || '0',
      s.planned_hours?.toFixed(1) || '0',
      s.delta_hours?.toFixed(1) || '0',
    ]);

    const csv = [headers, ...rows].map(row => row.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zeiterfassung-export-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, any> = {
      logged_in: "default",
      small_pause: "secondary",
      large_pause: "secondary",
      finished: "outline",
      logged_out: "outline",
    };

    const labels: Record<string, string> = {
      logged_in: "Eingeloggt",
      small_pause: "Kl. Pause",
      large_pause: "Gr. Pause",
      finished: "Beendet",
      logged_out: "Ausgeloggt",
    };

    return <Badge variant={variants[status] || "default"}>{labels[status] || status}</Badge>;
  };

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Filter & Aktionen</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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

            <div className="space-y-2">
              <Label>Anomalien</Label>
              <div className="flex items-center space-x-2 h-10">
                <Switch
                  id="anomaly-filter"
                  checked={showOnlyAnomalies}
                  onCheckedChange={setShowOnlyAnomalies}
                />
                <Label htmlFor="anomaly-filter" className="text-sm font-normal cursor-pointer">
                  Nur Anomalien anzeigen
                </Label>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2">
              <Button onClick={onRefresh} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Aktualisieren
              </Button>
              
              {selectedSessions.size > 0 && (
                <span className="text-sm text-muted-foreground">
                  {selectedSessions.size} ausgewählt
                </span>
              )}
            </div>
            
            <Button variant="outline" onClick={exportToCsv}>
              <Download className="h-4 w-4 mr-2" />
              CSV Export
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Sessions Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">{filteredSessions.length} Sessions</CardTitle>
            {showOnlyAnomalies && anomalySessionIds.size > 0 && (
              <Badge variant="outline" className="text-destructive border-destructive/30">
                <AlertTriangle className="h-3 w-3 mr-1" />
                {anomalySessionIds.size} mit Anomalien
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Keine Sessions gefunden
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={selectedSessions.size === filteredSessions.length && filteredSessions.length > 0}
                        onCheckedChange={toggleSelectAll}
                      />
                    </TableHead>
                    <TableHead>Agent</TableHead>
                    <TableHead>Datum</TableHead>
                    <TableHead>Start</TableHead>
                    <TableHead>Ende</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Soll</TableHead>
                    <TableHead className="text-right">Delta</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSessions.map((session) => {
                    const rowClass = getRowHighlightClass(session);
                    const sessionAnomalies = getSessionAnomalies(session.id);
                    
                    return (
                      <TableRow key={session.id} className={cn(rowClass)}>
                        <TableCell>
                          <Checkbox
                            checked={selectedSessions.has(session.id)}
                            onCheckedChange={() => toggleSession(session.id)}
                          />
                        </TableCell>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            {session.agent_name}
                            {sessionAnomalies.length > 0 && (
                              <AlertTriangle className="h-4 w-4 text-destructive" />
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {new Date(session.date).toLocaleDateString('de-DE')}
                        </TableCell>
                        <TableCell>
                          {session.start_time
                            ? new Date(session.start_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
                            : <span className="text-muted-foreground">-</span>
                          }
                        </TableCell>
                        <TableCell>
                          {session.end_time
                            ? new Date(session.end_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
                            : <span className="text-destructive">-</span>
                          }
                        </TableCell>
                        <TableCell>{getStatusBadge(session.status)}</TableCell>
                        <TableCell className="text-right">
                          {session.planned_hours?.toFixed(1) || '0'}h
                        </TableCell>
                        <TableCell className={cn(
                          "text-right font-medium",
                          (session.delta_hours || 0) < 0 ? "text-destructive" : "text-primary"
                        )}>
                          {(session.delta_hours || 0) > 0 ? '+' : ''}{session.delta_hours?.toFixed(1) || '0'}h
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={() => openEditDialog(session)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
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
                    <label htmlFor="endTimeNull" className="text-sm">Noch aktiv (keine End-Zeit)</label>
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
                  placeholder="Warum wird diese Session geändert? (mind. 10 Zeichen)"
                  value={editForm.reason}
                  onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                  rows={3}
                />
                {editForm.reason.length > 0 && editForm.reason.length < 10 && (
                  <p className="text-sm text-destructive">Mindestens 10 Zeichen erforderlich</p>
                )}
              </div>

              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Diese Änderung wird im Audit-Log protokolliert.
                </AlertDescription>
              </Alert>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={saving}>
              <X className="h-4 w-4 mr-2" />
              Abbrechen
            </Button>
            <Button onClick={saveChanges} disabled={saving || editForm.reason.length < 10}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}
              Speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
