import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Download, Upload, FileSpreadsheet, CheckCircle, AlertCircle, Save, Users, Edit } from "lucide-react";
import { format, startOfWeek, addDays, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { WeekSelector } from "./WeekSelector";
import { SHIFT_TIMES, SHIFT_LABELS } from "@/lib/constants/shiftColors";

interface Agent {
  id: string;
  name: string;
  email: string;
}

interface ParsedShift {
  agentId: string;
  agentName: string;
  date: string;
  startTime: string;
  endTime: string;
  shiftType: string;
}

interface EditablePattern {
  timeRange: string;
  startTime: string;
  endTime: string;
  suggestedName: string;
  userAssignedName: string;
  matchedShiftType: string | null;
  uniqueAgentIds: Set<string>;
  days: Set<number>;
}

interface ShiftUploadManagerProps {
  projectId: string;
}

const WEEKDAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

// Verfügbare Schichttypen für Dropdown
const AVAILABLE_SHIFT_TYPES = Object.keys(SHIFT_TIMES) as (keyof typeof SHIFT_TIMES)[];

// Toleranz-Matching: Vergleicht Zeiten mit ±15 Minuten Toleranz
function timeToMinutes(time: string): number {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}

function matchShiftTypeWithTolerance(startTime: string, endTime: string): string | null {
  const inputStart = timeToMinutes(startTime);
  const inputEnd = timeToMinutes(endTime);
  const TOLERANCE = 15; // Minuten
  
  for (const [shiftType, times] of Object.entries(SHIFT_TIMES)) {
    const shiftStart = timeToMinutes(times.start);
    const shiftEnd = timeToMinutes(times.end);
    
    const startMatch = Math.abs(inputStart - shiftStart) <= TOLERANCE;
    const endMatch = Math.abs(inputEnd - shiftEnd) <= TOLERANCE;
    
    if (startMatch && endMatch) {
      return shiftType;
    }
  }
  
  return null;
}

// Automatische Schichtnamen-Erkennung basierend auf Start- und Endzeit
function inferShiftName(startTime: string, endTime: string): string {
  const startHour = parseInt(startTime.split(":")[0]);
  const endHour = parseInt(endTime.split(":")[0]);
  const duration = endHour - startHour;
  
  // Sonderzeiten (Frei, etc.)
  if (startTime === "00:00" && endTime === "00:00") return "Frei";
  
  // Kurze Schichten = Teilzeit
  if (duration <= 5) {
    if (startHour <= 10) return "Teilzeit Vormittag";
    if (startHour >= 12) return "Teilzeit Nachmittag";
    return "Teilzeit";
  }
  
  if (duration <= 6) {
    return "Teilzeit 6h";
  }
  
  // Standard-Schichten nach Startzeit
  if (startHour <= 8) return "Frühschicht";
  if (startHour <= 10) return "Mittelschicht";
  if (startHour >= 11) return "Spätschicht";
  
  return `Schicht ${startTime}`;
}

// Pausenzeiten basierend auf Schichtzeiten berechnen
function calculateBreakTimes(startTime: string, endTime: string): { breakStart: string; breakEnd: string } {
  const startHour = parseInt(startTime.split(":")[0]);
  const endHour = parseInt(endTime.split(":")[0]);
  const duration = endHour - startHour;
  
  // Kurze Schichten ohne Pause
  if (duration <= 5) {
    return { breakStart: "00:00", breakEnd: "00:00" };
  }
  
  // Späte Schichten
  if (startHour >= 11) {
    return { breakStart: "15:00", breakEnd: "15:30" };
  }
  
  // Standard: Mittagspause
  return { breakStart: "12:00", breakEnd: "12:30" };
}

// Zeitbereich parsen (z.B. "08:00-16:30" oder "8-16:30" oder "8:00 - 16:30")
function parseTimeRange(input: string): { startTime: string; endTime: string } | null {
  if (!input || input.trim() === "" || input.trim().toLowerCase() === "x" || input.trim() === "-") {
    return null; // Frei
  }
  
  // Normalisieren: Leerzeichen entfernen
  const normalized = input.replace(/\s/g, "");
  
  // Format: HH:MM-HH:MM oder H:MM-HH:MM oder HH-HH:MM etc.
  const timeRangeRegex = /^(\d{1,2}):?(\d{2})?-(\d{1,2}):?(\d{2})?$/;
  const match = normalized.match(timeRangeRegex);
  
  if (match) {
    const startHour = match[1].padStart(2, "0");
    const startMin = match[2] || "00";
    const endHour = match[3].padStart(2, "0");
    const endMin = match[4] || "00";
    
    return {
      startTime: `${startHour}:${startMin}`,
      endTime: `${endHour}:${endMin}`,
    };
  }
  
  return null;
}

export function ShiftUploadManager({ projectId }: ShiftUploadManagerProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [parsedShifts, setParsedShifts] = useState<ParsedShift[]>([]);
  const [editablePatterns, setEditablePatterns] = useState<EditablePattern[]>([]);
  const [showPatternConfirmation, setShowPatternConfirmation] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showSaveTemplateDialog, setShowSaveTemplateDialog] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [selectedWeekStart, setSelectedWeekStart] = useState<Date>(
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(selectedWeekStart, i));

  useEffect(() => {
    fetchAgents();
  }, [projectId]);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("project_agents")
        .select(`
          agent_id,
          users:agent_id (
            id,
            name,
            email
          )
        `)
        .eq("project_id", projectId);

      if (error) throw error;

      const agentList = (data || [])
        .map(pa => pa.users as unknown as Agent)
        .filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name));

      setAgents(agentList);
    } catch (error) {
      console.error("Error fetching agents:", error);
      toast.error("Mitarbeiter konnten nicht geladen werden");
    } finally {
      setLoading(false);
    }
  };

  const generateCSV = () => {
    // Vereinfachte CSV: Agent_ID, Name, Mo, Di, Mi, Do, Fr, Sa, So
    // Werte sind Zeitbereiche wie "08:00-16:30"
    const headers = ["Agent_ID", "Name", ...WEEKDAY_NAMES];

    const rows = agents.map(agent => [agent.id, agent.name, "", "", "", "", "", "", ""]);

    const csvContent = [
      headers.join(";"),
      ...rows.map(row => row.join(";"))
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `schichtplan_${format(selectedWeekStart, "yyyy-MM-dd")}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    toast.success("CSV-Vorlage wurde heruntergeladen");
  };

  // Verbesserte Schichtmustererkennung mit einzigartiger Mitarbeiterzählung
  const detectShiftPatternsImproved = (shifts: ParsedShift[]): EditablePattern[] => {
    const patternMap = new Map<string, EditablePattern>();
    
    shifts.forEach(shift => {
      const timeRange = `${shift.startTime}-${shift.endTime}`;
      const dayOfWeek = parseISO(shift.date).getDay();
      const isoDay = dayOfWeek === 0 ? 7 : dayOfWeek; // Sonntag = 7
      
      if (patternMap.has(timeRange)) {
        const pattern = patternMap.get(timeRange)!;
        pattern.uniqueAgentIds.add(shift.agentId);
        pattern.days.add(isoDay);
      } else {
        // Toleranz-Matching mit SHIFT_TIMES
        const matchedType = matchShiftTypeWithTolerance(shift.startTime, shift.endTime);
        const suggestedName = matchedType || inferShiftName(shift.startTime, shift.endTime);
        
        patternMap.set(timeRange, {
          timeRange,
          startTime: shift.startTime,
          endTime: shift.endTime,
          suggestedName,
          userAssignedName: suggestedName,
          matchedShiftType: matchedType,
          uniqueAgentIds: new Set([shift.agentId]),
          days: new Set([isoDay]),
        });
      }
    });
    
    // Sortieren nach Startzeit
    return Array.from(patternMap.values()).sort((a, b) => 
      a.startTime.localeCompare(b.startTime)
    );
  };

  // Handler für Namensänderung im Bestätigungsdialog
  const handlePatternNameChange = (index: number, newName: string) => {
    setEditablePatterns(prev => prev.map((pattern, i) => 
      i === index ? { ...pattern, userAssignedName: newName } : pattern
    ));
  };

  // Handler für Dropdown-Auswahl
  const handlePatternTypeSelect = (index: number, shiftType: string) => {
    const times = SHIFT_TIMES[shiftType as keyof typeof SHIFT_TIMES];
    setEditablePatterns(prev => prev.map((pattern, i) => 
      i === index ? { 
        ...pattern, 
        userAssignedName: shiftType,
        matchedShiftType: shiftType
      } : pattern
    ));
  };

  // Bestätigte Muster auf die Schichten anwenden
  const applyConfirmedPatterns = () => {
    // Schichtnamen in parsedShifts aktualisieren basierend auf userAssignedName
    const patternNameMap = new Map<string, string>();
    editablePatterns.forEach(pattern => {
      patternNameMap.set(pattern.timeRange, pattern.userAssignedName);
    });
    
    const updatedShifts = parsedShifts.map(shift => ({
      ...shift,
      shiftType: patternNameMap.get(`${shift.startTime}-${shift.endTime}`) || shift.shiftType
    }));
    
    setParsedShifts(updatedShifts);
    setShowPatternConfirmation(false);
    setShowPreview(true);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const text = await file.text();
      const lines = text.split("\n").filter(line => line.trim());
      
      if (lines.length < 2) {
        throw new Error("CSV-Datei ist leer oder ungültig");
      }

      const shifts: ParsedShift[] = [];

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(";").map(v => v.trim());
        const agentId = values[0];
        const agentName = values[1];

        if (!agentId) continue;

        // Parse jeden Tag (Index 2-8 = Mo-So)
        for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
          const rawValue = values[2 + dayIndex] || "";
          
          if (!rawValue || rawValue.trim() === "") continue;

          const timeRange = parseTimeRange(rawValue);
          
          if (timeRange) {
            // Vorläufiger Name - wird im Bestätigungsdialog finalisiert
            const shiftType = matchShiftTypeWithTolerance(timeRange.startTime, timeRange.endTime) 
              || inferShiftName(timeRange.startTime, timeRange.endTime);
            
            shifts.push({
              agentId,
              agentName,
              date: format(weekDays[dayIndex], "yyyy-MM-dd"),
              startTime: timeRange.startTime,
              endTime: timeRange.endTime,
              shiftType,
            });
          }
        }
      }

      if (shifts.length === 0) {
        toast.error("Keine Schichtdaten in der CSV gefunden");
        return;
      }

      // Verbesserte Mustererkennung mit einzigartiger Mitarbeiterzählung
      const patterns = detectShiftPatternsImproved(shifts);
      
      setParsedShifts(shifts);
      setEditablePatterns(patterns);
      
      // Zeige zuerst den Bestätigungsdialog für Schichtnamen
      setShowPatternConfirmation(true);
      
      const uniqueAgentCount = new Set(shifts.map(s => s.agentId)).size;
      toast.success(`${shifts.length} Schichten von ${uniqueAgentCount} Mitarbeitern erkannt`);
    } catch (error) {
      console.error("Error parsing CSV:", error);
      toast.error("CSV konnte nicht verarbeitet werden");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const applyUploadedShifts = async () => {
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Nicht angemeldet");

      const { data: currentUserData } = await supabase
        .from("users")
        .select("id")
        .eq("auth_user_id", userData.user.id)
        .single();

      if (!currentUserData) throw new Error("Benutzer nicht gefunden");

      // Bestehende Overrides für diese Woche und CSV-Mitarbeiter löschen
      // Lösung 2: Komplette Woche für alle CSV-Agenten ersetzen
      const agentIds = [...new Set(parsedShifts.map(s => s.agentId))];
      const allWeekDates = weekDays.map(d => format(d, "yyyy-MM-dd"));

      await supabase
        .from("shift_overrides")
        .delete()
        .in("agent_id", agentIds)
        .in("date", allWeekDates);

      // weekly_schedules für diese Woche löschen
      const weekStart = format(weekDays[0], "yyyy-MM-dd");
      const { error: deleteWeeklyError } = await supabase
        .from("weekly_schedules")
        .delete()
        .in("agent_id", agentIds)
        .eq("week_start", weekStart);

      if (deleteWeeklyError) {
        console.error("Fehler beim Löschen der weekly_schedules:", deleteWeeklyError);
      }

      // Neue Overrides einfügen
      const overrides = parsedShifts.map(shift => {
        const breakTimes = calculateBreakTimes(shift.startTime, shift.endTime);
        return {
          agent_id: shift.agentId,
          date: shift.date,
          shift_type: shift.shiftType,
          shift_start: shift.startTime,
          shift_end: shift.endTime,
          break_start: breakTimes.breakStart,
          break_end: breakTimes.breakEnd,
          created_by: currentUserData.id,
        };
      });

      const { error: insertError } = await supabase
        .from("shift_overrides")
        .insert(overrides);

      if (insertError) throw insertError;

      toast.success(`${parsedShifts.length} Schichten wurden übernommen`);
      
      // Cache invalidieren, damit Hauptansicht neue Daten lädt
      queryClient.invalidateQueries({ queryKey: ['shift-planning', projectId] });
      
      setShowPreview(false);
      setShowSaveTemplateDialog(true);
    } catch (error) {
      console.error("Error applying shifts:", error);
      toast.error("Schichten konnten nicht gespeichert werden");
    } finally {
      setUploading(false);
    }
  };

  const saveAsTemplate = async () => {
    if (!templateName.trim()) {
      toast.error("Bitte einen Namen für die Vorlage eingeben");
      return;
    }

    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Nicht angemeldet");

      const { data: currentUserData } = await supabase
        .from("users")
        .select("id")
        .eq("auth_user_id", userData.user.id)
        .single();

      if (!currentUserData) throw new Error("Benutzer nicht gefunden");

      // Template aus bestätigten Mustern erstellen (mit korrekter Mitarbeiterzählung)
      const templateData = {
        shifts: editablePatterns.map(pattern => ({
          name: pattern.userAssignedName,
          start_time: pattern.startTime,
          end_time: pattern.endTime,
          days: Array.from(pattern.days).sort(),
          employee_count: pattern.uniqueAgentIds.size,
        })),
      };

      const { error } = await supabase
        .from("shift_templates")
        .insert({
          project_id: projectId,
          name: templateName,
          description: `Erstellt aus CSV-Upload am ${format(new Date(), "dd.MM.yyyy")} - ${editablePatterns.length} Schichttypen erkannt`,
          template_data: templateData,
          created_by: currentUserData.id,
        });

      if (error) throw error;

      toast.success("Schichtvorlage wurde gespeichert");
      setShowSaveTemplateDialog(false);
      setTemplateName("");
      setParsedShifts([]);
      setEditablePatterns([]);
    } catch (error) {
      console.error("Error saving template:", error);
      toast.error("Vorlage konnte nicht gespeichert werden");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Wochenauswahl */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Woche auswählen</CardTitle>
          <CardDescription>
            Wähle die Woche für den Schichtplan-Upload
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WeekSelector
            selectedWeek={selectedWeekStart}
            onWeekChange={setSelectedWeekStart}
          />
        </CardContent>
      </Card>

      {/* Download/Upload Bereich */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Download className="h-5 w-5" />
              CSV-Vorlage herunterladen
            </CardTitle>
            <CardDescription>
              Lade die Vorlage mit allen {agents.length} Mitarbeitern herunter
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm font-medium mb-2">
                  CSV-Format: Agent_ID, Name, Mo, Di, Mi, Do, Fr, Sa, So
                </p>
                <p className="text-sm text-muted-foreground mb-3">
                  Trage die Arbeitszeiten als Zeitbereich ein, z.B.:
                </p>
                <div className="grid grid-cols-1 gap-1 text-sm">
                  <code className="bg-background px-2 py-1 rounded">08:00-16:30</code>
                  <code className="bg-background px-2 py-1 rounded">09:30-18:00</code>
                  <code className="bg-background px-2 py-1 rounded">11:30-20:00</code>
                </div>
                <p className="text-xs text-muted-foreground mt-3">
                  Leere Felder oder "x" = Freier Tag
                </p>
              </div>
              <Button onClick={generateCSV} className="w-full" disabled={agents.length === 0}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                CSV-Vorlage herunterladen
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Upload className="h-5 w-5" />
              Schichtplan hochladen
            </CardTitle>
            <CardDescription>
              Lade die ausgefüllte CSV hoch - Schichtmuster werden automatisch erkannt
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="p-4 bg-primary/10 border border-primary/20 rounded-lg">
                <div className="flex items-start gap-2">
                  <CheckCircle className="h-5 w-5 text-primary mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-primary">Automatische Erkennung</p>
                    <p className="text-muted-foreground">
                      Das System erkennt Schichtmuster aus den Uhrzeiten und zählt die Mitarbeiter pro Schicht.
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-5 w-5 text-destructive mt-0.5" />
                  <p className="text-sm text-destructive">
                    Hochgeladene Daten überschreiben bestehende Schichtplanungen.
                  </p>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button 
                onClick={() => fileInputRef.current?.click()} 
                className="w-full"
                variant="outline"
                disabled={uploading}
              >
                {uploading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                    Verarbeite...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    CSV-Datei auswählen
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Schichtnamen-Bestätigungsdialog */}
      <Dialog open={showPatternConfirmation} onOpenChange={setShowPatternConfirmation}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit className="h-5 w-5" />
              Schichtnamen bestätigen
            </DialogTitle>
            <DialogDescription>
              Überprüfe und passe die erkannten Schichtnamen an. Die Zeiten können nicht geändert werden.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {editablePatterns.map((pattern, index) => (
              <Card key={index} className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Linke Spalte: Zeitinfos (nicht editierbar) */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Zeitbereich:</span>
                      <Badge variant="outline" className="font-mono">
                        {pattern.startTime} - {pattern.endTime}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-primary font-medium">
                        {pattern.uniqueAgentIds.size} Mitarbeiter
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Tage: {Array.from(pattern.days).sort().map(d => WEEKDAY_NAMES[d - 1]).join(", ")}
                    </div>
                    {pattern.matchedShiftType && (
                      <div className="text-xs text-primary/80">
                        Automatisch erkannt als "{pattern.matchedShiftType}"
                      </div>
                    )}
                  </div>

                  {/* Rechte Spalte: Namensauswahl */}
                  <div className="space-y-2">
                    <Label htmlFor={`pattern-name-${index}`}>Schichtname</Label>
                    <div className="flex gap-2">
                      <Input
                        id={`pattern-name-${index}`}
                        value={pattern.userAssignedName}
                        onChange={(e) => handlePatternNameChange(index, e.target.value)}
                        className="flex-1"
                      />
                      <Select
                        value={pattern.matchedShiftType || ""}
                        onValueChange={(value) => handlePatternTypeSelect(index, value)}
                      >
                        <SelectTrigger className="w-[140px]">
                          <SelectValue placeholder="Vorlage" />
                        </SelectTrigger>
                        <SelectContent className="bg-popover border shadow-md">
                          {AVAILABLE_SHIFT_TYPES.map(type => (
                            <SelectItem key={type} value={type}>
                              {SHIFT_LABELS[type as keyof typeof SHIFT_LABELS] || type}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPatternConfirmation(false)}>
              Abbrechen
            </Button>
            <Button onClick={applyConfirmedPatterns}>
              <CheckCircle className="mr-2 h-4 w-4" />
              Namen bestätigen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Vorschau Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Schichtplan-Vorschau</DialogTitle>
            <DialogDescription>
              {parsedShifts.length} Schichten für {new Set(parsedShifts.map(s => s.agentId)).size} Mitarbeiter
            </DialogDescription>
          </DialogHeader>

          {/* Zusammenfassung der bestätigten Muster */}
          <div className="space-y-4">
            <h3 className="font-medium flex items-center gap-2">
              <Users className="h-4 w-4" />
              Bestätigte Schichttypen
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {editablePatterns.map((pattern, index) => (
                <Card key={index} className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="secondary" className="text-sm">
                      {pattern.userAssignedName}
                    </Badge>
                    <span className="text-sm font-medium text-primary">
                      {pattern.uniqueAgentIds.size} Mitarbeiter
                    </span>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    <p>Zeit: {pattern.startTime} - {pattern.endTime}</p>
                    <p>Tage: {Array.from(pattern.days).sort().map(d => WEEKDAY_NAMES[d - 1]).join(", ")}</p>
                  </div>
                </Card>
              ))}
            </div>
          </div>

          {/* Wochenplan-Vorschau */}
          <div className="border rounded-lg overflow-auto max-h-[400px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-background z-10 min-w-[140px]">Mitarbeiter</TableHead>
                  {weekDays.map((day, index) => (
                    <TableHead key={index} className="text-center min-w-[100px]">
                      <div className="font-medium">{WEEKDAY_NAMES[index]}</div>
                      <div className="text-xs text-muted-foreground font-normal">
                        {format(day, "dd.MM")}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(() => {
                  // Gruppiere Schichten nach Mitarbeiter
                  const agentShiftsMap = new Map<string, { name: string; shifts: Map<string, ParsedShift> }>();
                  
                  parsedShifts.forEach(shift => {
                    if (!agentShiftsMap.has(shift.agentId)) {
                      agentShiftsMap.set(shift.agentId, {
                        name: shift.agentName,
                        shifts: new Map()
                      });
                    }
                    agentShiftsMap.get(shift.agentId)!.shifts.set(shift.date, shift);
                  });
                  
                  // Sortiere nach Name
                  const sortedAgents = Array.from(agentShiftsMap.entries())
                    .sort((a, b) => a[1].name.localeCompare(b[1].name));
                  
                  return sortedAgents.map(([agentId, agentData]) => (
                    <TableRow key={agentId}>
                      <TableCell className="sticky left-0 bg-background z-10 font-medium">
                        {agentData.name}
                      </TableCell>
                      {weekDays.map((day, dayIndex) => {
                        const dateStr = format(day, "yyyy-MM-dd");
                        const shift = agentData.shifts.get(dateStr);
                        
                        return (
                          <TableCell key={dayIndex} className="text-center p-1">
                            {shift ? (
                              <div className="space-y-0.5">
                                <Badge variant="secondary" className="text-xs whitespace-nowrap">
                                  {shift.shiftType}
                                </Badge>
                                <div className="text-xs text-muted-foreground">
                                  {shift.startTime}-{shift.endTime}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted-foreground text-xs">-</span>
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ));
                })()}
              </TableBody>
            </Table>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPreview(false)}>
              Abbrechen
            </Button>
            <Button onClick={applyUploadedShifts} disabled={uploading}>
              {uploading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                  Speichere...
                </>
              ) : (
                <>
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Schichten übernehmen
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Als Vorlage speichern Dialog */}
      <Dialog open={showSaveTemplateDialog} onOpenChange={setShowSaveTemplateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Save className="h-5 w-5" />
              Als Schichtvorlage speichern?
            </DialogTitle>
            <DialogDescription>
              Die bestätigten Schichtmuster können als Vorlage für zukünftige Planungen gespeichert werden.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Zusammenfassung der bestätigten Muster */}
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-sm font-medium mb-2">Bestätigte Schichtmuster:</p>
              <div className="space-y-1">
                {editablePatterns.map((pattern, index) => (
                  <div key={index} className="text-sm flex justify-between">
                    <span>{pattern.userAssignedName} ({pattern.startTime}-{pattern.endTime})</span>
                    <span className="text-muted-foreground">{pattern.uniqueAgentIds.size} MA</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="templateName">Name der Vorlage</Label>
              <Input
                id="templateName"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="z.B. Standard-Woche, Sommerplan"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowSaveTemplateDialog(false);
              setParsedShifts([]);
              setEditablePatterns([]);
            }}>
              Nein, danke
            </Button>
            <Button onClick={saveAsTemplate}>
              <Save className="mr-2 h-4 w-4" />
              Als Vorlage speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
