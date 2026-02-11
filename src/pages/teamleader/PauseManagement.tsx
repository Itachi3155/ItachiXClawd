import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { format, startOfWeek } from "date-fns";
import { de } from "date-fns/locale";
import { UtensilsCrossed, Save, Loader2 } from "lucide-react";
import { WeekSelector } from "@/components/shift-planning/WeekSelector";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";

interface AgentSchedule {
  id: string;
  agent_id: string;
  agent_name: string;
  shift_type: string;
  shift_start: string | null;
  shift_end: string | null;
  break_start: string;
  break_end: string;
  day_off: number;
  work_days: number[];
  planned_large_break_start: string | null;
  planned_large_break_duration: number | null;
}

export default function PauseManagement() {
  const { profile } = useAuth();
  const [selectedWeek, setSelectedWeek] = useState<Date>(new Date());
  const [schedules, setSchedules] = useState<AgentSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editedSchedules, setEditedSchedules] = useState<Record<string, { breakStart: string; breakDuration: number }>>({});

  const weekStart = startOfWeek(selectedWeek, { weekStartsOn: 1 });
  const weekStartStr = format(weekStart, "yyyy-MM-dd");

  useEffect(() => {
    loadSchedules();
  }, [weekStartStr]);

  const loadSchedules = async () => {
    setLoading(true);
    
    // First get agents for teamleader
    const { data: agentsData, error: agentsError } = await supabase.rpc('get_agents_for_teamleader');
    
    if (agentsError) {
      console.error('Error loading agents:', agentsError);
      toast.error('Fehler beim Laden der Agenten');
      setLoading(false);
      return;
    }

    if (!agentsData || agentsData.length === 0) {
      setSchedules([]);
      setLoading(false);
      return;
    }

    const agentIds = agentsData.map(a => a.agent_id);
    const agentMap = new Map(agentsData.map(a => [a.agent_id, a.agent_name]));

    // Load weekly schedules for these agents
    const { data: schedulesData, error: schedulesError } = await supabase
      .from('weekly_schedules')
      .select('*')
      .eq('week_start', weekStartStr)
      .in('agent_id', agentIds);

    if (schedulesError) {
      console.error('Error loading schedules:', schedulesError);
      toast.error('Fehler beim Laden der Schichtpläne');
      setLoading(false);
      return;
    }

    const formattedSchedules: AgentSchedule[] = (schedulesData || []).map(schedule => ({
      id: schedule.id,
      agent_id: schedule.agent_id,
      agent_name: agentMap.get(schedule.agent_id) || 'Unbekannt',
      shift_type: schedule.shift_type,
      shift_start: schedule.shift_start,
      shift_end: schedule.shift_end,
      break_start: schedule.break_start,
      break_end: schedule.break_end,
      day_off: schedule.day_off,
      work_days: schedule.work_days || [1, 2, 3, 4, 5, 6],
      planned_large_break_start: schedule.planned_large_break_start,
      planned_large_break_duration: schedule.planned_large_break_duration
    }));

    // Sort by shift start time
    formattedSchedules.sort((a, b) => {
      const aStart = a.shift_start || '99:99';
      const bStart = b.shift_start || '99:99';
      return aStart.localeCompare(bStart);
    });

    setSchedules(formattedSchedules);
    
    // Initialize edited values from existing data
    const initialEdits: Record<string, { breakStart: string; breakDuration: number }> = {};
    formattedSchedules.forEach(s => {
      initialEdits[s.id] = {
        breakStart: s.planned_large_break_start || '',
        breakDuration: s.planned_large_break_duration || 30
      };
    });
    setEditedSchedules(initialEdits);
    
    setLoading(false);
  };

  const handleBreakStartChange = (scheduleId: string, value: string) => {
    setEditedSchedules(prev => ({
      ...prev,
      [scheduleId]: {
        ...prev[scheduleId],
        breakStart: value
      }
    }));
  };

  const handleBreakDurationChange = (scheduleId: string, value: number) => {
    setEditedSchedules(prev => ({
      ...prev,
      [scheduleId]: {
        ...prev[scheduleId],
        breakDuration: value
      }
    }));
  };

  const saveSchedule = async (scheduleId: string) => {
    const edited = editedSchedules[scheduleId];
    if (!edited) return;

    setSaving(true);

    const { error } = await supabase
      .from('weekly_schedules')
      .update({
        planned_large_break_start: edited.breakStart || null,
        planned_large_break_duration: edited.breakDuration,
        modified_at: new Date().toISOString()
      })
      .eq('id', scheduleId);

    if (error) {
      console.error('Error saving schedule:', error);
      toast.error('Fehler beim Speichern');
      setSaving(false);
      return;
    }

    toast.success('Pausenplanung gespeichert');
    setSaving(false);
    loadSchedules();
  };

  const saveAllSchedules = async () => {
    setSaving(true);
    let hasError = false;

    for (const schedule of schedules) {
      const edited = editedSchedules[schedule.id];
      if (!edited) continue;

      // Only save if there's a break start time
      if (!edited.breakStart) continue;

      const { error } = await supabase
        .from('weekly_schedules')
        .update({
          planned_large_break_start: edited.breakStart,
          planned_large_break_duration: edited.breakDuration,
          modified_at: new Date().toISOString()
        })
        .eq('id', schedule.id);

      if (error) {
        console.error('Error saving schedule:', error);
        hasError = true;
      }
    }

    if (hasError) {
      toast.error('Einige Einträge konnten nicht gespeichert werden');
    } else {
      toast.success('Alle Pausenplanungen gespeichert');
    }

    setSaving(false);
    loadSchedules();
  };

  const formatTimeDisplay = (time: string | null) => {
    if (!time) return '-';
    return time.slice(0, 5); // Format HH:mm
  };

  const getWorkDaysDisplay = (workDays: number[], dayOff: number) => {
    const dayNames = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
    const workingDays = workDays
      .filter(d => d !== dayOff)
      .map(d => dayNames[d - 1])
      .join(', ');
    return workingDays || '-';
  };

  const getDayOffDisplay = (dayOff: number) => {
    const dayNames = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
    return dayNames[dayOff - 1] || '-';
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          title="Pausenplanung"
          subtitle="Große unbezahlte Pausen für Agenten planen"
          icon={UtensilsCrossed}
        />

        <WeekSelector selectedWeek={selectedWeek} onWeekChange={setSelectedWeek} />

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg">
                Schichtplanung KW {format(weekStart, 'I', { locale: de })}
              </CardTitle>
              <CardDescription>
                Geben Sie für jeden Agenten den geplanten Pausenbeginn und die Dauer ein
              </CardDescription>
            </div>
            {schedules.length > 0 && (
              <Button onClick={saveAllSchedules} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                Alle speichern
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : schedules.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                Keine Schichtpläne für diese Woche gefunden.
                <br />
                <span className="text-sm">
                  Bitte stellen Sie sicher, dass der WMF Schichten für diese Woche geplant hat.
                </span>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Schichttyp</TableHead>
                    <TableHead>Arbeitszeit</TableHead>
                    <TableHead>Arbeitstage</TableHead>
                    <TableHead>Freier Tag</TableHead>
                    <TableHead>Große Pause Beginn</TableHead>
                    <TableHead>Dauer (min)</TableHead>
                    <TableHead className="text-right">Aktion</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {schedules.map(schedule => (
                    <TableRow key={schedule.id}>
                      <TableCell className="font-medium">{schedule.agent_name}</TableCell>
                      <TableCell>{schedule.shift_type}</TableCell>
                      <TableCell>
                        {formatTimeDisplay(schedule.shift_start)} - {formatTimeDisplay(schedule.shift_end)}
                      </TableCell>
                      <TableCell>{getWorkDaysDisplay(schedule.work_days, schedule.day_off)}</TableCell>
                      <TableCell>{getDayOffDisplay(schedule.day_off)}</TableCell>
                      <TableCell>
                        <Input
                          type="time"
                          value={editedSchedules[schedule.id]?.breakStart || ''}
                          onChange={(e) => handleBreakStartChange(schedule.id, e.target.value)}
                          className="w-28"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={15}
                          max={90}
                          value={editedSchedules[schedule.id]?.breakDuration || 30}
                          onChange={(e) => handleBreakDurationChange(schedule.id, parseInt(e.target.value) || 30)}
                          className="w-20"
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => saveSchedule(schedule.id)}
                          disabled={saving}
                        >
                          <Save className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
