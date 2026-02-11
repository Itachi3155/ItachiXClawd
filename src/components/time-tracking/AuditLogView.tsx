import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Eye, Loader2 } from "lucide-react";

interface AuditLog {
  id: string;
  created_at: string;
  action_type: string;
  agent_id: string;
  agent_name: string;
  modified_by_id: string;
  modified_by_name: string;
  old_values: any;
  new_values: any;
  session_date: string;
  reason: string | null;
}

interface AuditLogViewProps {
  projectId: string;
}

export default function AuditLogView({ projectId }: AuditLogViewProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("30");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("all");
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  useEffect(() => {
    if (user && projectId) {
      loadAgents();
      fetchAuditLogs();
    }
  }, [user, projectId, selectedPeriod, selectedType, selectedAgentId]);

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

  const fetchAuditLogs = async () => {
    setLoading(true);

    try {
      const { data, error } = await supabase.rpc('get_work_corrections_for_project', {
        p_project_id: projectId,
        p_days_back: parseInt(selectedPeriod)
      }) as { data: AuditLog[] | null; error: any };

      if (error) throw error;

      let filtered = (data || []) as AuditLog[];

      if (selectedType !== 'all') {
        filtered = filtered.filter(log => log.action_type === selectedType);
      }

      if (selectedAgentId !== 'all') {
        filtered = filtered.filter(log => log.agent_id === selectedAgentId);
      }

      setAuditLogs(filtered);
    } catch (error: any) {
      console.error('Error fetching audit logs:', error);
      toast({
        title: "Fehler beim Laden",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const getActionBadge = (actionType: string) => {
    const variants: Record<string, any> = {
      manual_edit: "default",
      cleanup: "secondary",
      auto_logout: "outline",
      system: "outline"
    };

    const labels: Record<string, string> = {
      manual_edit: "Manuelle Änderung",
      cleanup: "Cleanup",
      auto_logout: "Auto-Logout",
      system: "System"
    };

    return (
      <Badge variant={variants[actionType] || "default"}>
        {labels[actionType] || actionType}
      </Badge>
    );
  };

  const getFieldLabel = (field: string): string => {
    const labels: Record<string, string> = {
      start_time: 'Startzeit',
      end_time: 'Endzeit',
      status: 'Status',
      pause_small_total_minutes: 'Kleine Pause',
      pause_large_total_minutes: 'Große Pause',
      pause_small_start: 'Kleine Pause Start',
      pause_small_end: 'Kleine Pause Ende',
      pause_large_start: 'Große Pause Start',
      pause_large_end: 'Große Pause Ende',
      planned_hours: 'Geplante Stunden',
      gross_hours: 'Bruttostunden',
      net_hours: 'Nettostunden',
      delta_hours: 'Deltastunden'
    };
    return labels[field] || field;
  };

  const formatValue = (field: string, value: any): string => {
    if (value === null || value === undefined) return 'nicht gesetzt';
    
    // Status übersetzen
    if (field === 'status') {
      const statusLabels: Record<string, string> = {
        logged_in: 'Eingeloggt',
        on_break: 'In Pause',
        logged_out: 'Ausgeloggt',
        ready: 'Bereit'
      };
      return statusLabels[value] || value;
    }
    
    // Zeitstempel formatieren
    if (field.includes('time') && typeof value === 'string' && value.includes('T')) {
      const date = new Date(value);
      return date.toLocaleString('de-DE', { 
        day: '2-digit', 
        month: '2-digit', 
        year: 'numeric',
        hour: '2-digit', 
        minute: '2-digit'
      }) + ' Uhr';
    }
    
    // Minuten formatieren
    if (field.includes('minutes')) {
      return `${value} Minuten`;
    }
    
    // Stunden formatieren
    if (field.includes('hours')) {
      return `${value} Stunden`;
    }
    
    return String(value);
  };

  const formatFieldChanges = (oldValues: any, newValues: any): string => {
    const changes: string[] = [];
    const ignoreFields = ['small_pauses', 'large_pauses', 'id', 'created_at', 'updated_at'];
    
    const allFields = new Set([...Object.keys(oldValues || {}), ...Object.keys(newValues || {})]);
    
    allFields.forEach(field => {
      if (ignoreFields.includes(field)) return;
      
      const oldVal = oldValues?.[field];
      const newVal = newValues?.[field];
      
      if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
        changes.push(getFieldLabel(field));
      }
    });

    return changes.length > 0 ? changes.join(', ') : 'Keine Änderungen';
  };

  const formatDetailedChanges = (oldValues: any, newValues: any): JSX.Element => {
    const ignoreFields = ['small_pauses', 'large_pauses', 'id', 'created_at', 'updated_at', 'agent_id', 'project_id'];
    const allFields = new Set([...Object.keys(oldValues || {}), ...Object.keys(newValues || {})]);
    const changes: JSX.Element[] = [];
    
    allFields.forEach(field => {
      if (ignoreFields.includes(field)) return;
      
      const oldVal = oldValues?.[field];
      const newVal = newValues?.[field];
      
      if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
        changes.push(
          <div key={field} className="py-2 border-b border-border/50 last:border-0">
            <div className="font-semibold text-foreground mb-1">{getFieldLabel(field)}</div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-muted-foreground">Alt:</span>
                <div className="text-destructive line-through mt-1">{formatValue(field, oldVal)}</div>
              </div>
              <div>
                <span className="text-muted-foreground">Neu:</span>
                <div className="text-primary font-medium mt-1">{formatValue(field, newVal)}</div>
              </div>
            </div>
          </div>
        );
      }
    });

    return <div className="space-y-2">{changes.length > 0 ? changes : <p className="text-muted-foreground">Keine Änderungen</p>}</div>;
  };

  const viewDetails = (log: AuditLog) => {
    setSelectedLog(log);
    setDetailDialogOpen(true);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Filter</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                  <SelectItem value="90">Letzte 90 Tage</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Typ</Label>
              <Select value={selectedType} onValueChange={setSelectedType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle Typen</SelectItem>
                  <SelectItem value="manual_edit">Manuelle Änderung</SelectItem>
                  <SelectItem value="cleanup">Cleanup</SelectItem>
                  <SelectItem value="auto_logout">Auto-Logout</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Agent</Label>
              <Select value={selectedAgentId} onValueChange={setSelectedAgentId}>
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
          </div>

          <Button onClick={fetchAuditLogs} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Aktualisieren
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{auditLogs.length} Audit-Logs</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              Keine Audit-Logs gefunden
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Zeitstempel</TableHead>
                  <TableHead>Typ</TableHead>
                  <TableHead>Agent</TableHead>
                  <TableHead>Geändert von</TableHead>
                  <TableHead>Datum</TableHead>
                  <TableHead>Änderungen</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell>
                      {new Date(log.created_at).toLocaleString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </TableCell>
                    <TableCell>{getActionBadge(log.action_type)}</TableCell>
                    <TableCell className="font-medium">{log.agent_name}</TableCell>
                    <TableCell>{log.modified_by_name}</TableCell>
                    <TableCell>{new Date(log.session_date).toLocaleDateString('de-DE')}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                      {formatFieldChanges(log.old_values, log.new_values)}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => viewDetails(log)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Audit-Log Details</DialogTitle>
            <DialogDescription>
              Detaillierte Informationen über die Änderung
            </DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 pb-4 border-b border-border">
                <div>
                  <Label className="text-muted-foreground">Datum</Label>
                  <div className="font-medium">{new Date(selectedLog.session_date).toLocaleDateString('de-DE')}</div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Zeitpunkt</Label>
                  <div className="font-medium">{new Date(selectedLog.created_at).toLocaleString('de-DE', { 
                    day: '2-digit', 
                    month: '2-digit', 
                    year: 'numeric',
                    hour: '2-digit', 
                    minute: '2-digit'
                  })} Uhr</div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Agent</Label>
                  <div className="font-medium">{selectedLog.agent_name}</div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Geändert von</Label>
                  <div className="font-medium">{selectedLog.modified_by_name}</div>
                </div>
              </div>
              
              <div>
                <Label className="text-muted-foreground mb-3 block">Änderungen im Detail</Label>
                <div className="bg-muted/30 rounded-md p-4">
                  {formatDetailedChanges(selectedLog.old_values, selectedLog.new_values)}
                </div>
              </div>
              
              {selectedLog.reason && (
                <div>
                  <Label className="text-muted-foreground mb-2 block">Begründung</Label>
                  <div className="bg-primary/5 p-3 rounded-md border border-primary/20 text-sm">
                    {selectedLog.reason}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
