import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus, Edit2, Trash2, Clock, Users } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

interface PeakTimeDefinition {
  id: string;
  project_id: string;
  name: string;
  time_start: string;
  time_end: string;
  required_agents: number;
  applies_to_days: number[];
  active: boolean;
  notes?: string;
  created_at: string;
}

interface PeakTimeManagerProps {
  projectId: string;
}

const WEEKDAYS = [
  { value: 1, label: "Mo" },
  { value: 2, label: "Di" },
  { value: 3, label: "Mi" },
  { value: 4, label: "Do" },
  { value: 5, label: "Fr" },
  { value: 6, label: "Sa" },
  { value: 7, label: "So" },
];

export function PeakTimeManager({ projectId }: PeakTimeManagerProps) {
  const { toast } = useToast();
  const [peakTimes, setPeakTimes] = useState<PeakTimeDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  // Form state
  const [formData, setFormData] = useState({
    name: "",
    time_start: "",
    time_end: "",
    required_agents: 1,
    applies_to_days: [1, 2, 3, 4, 5] as number[],
    active: true,
    notes: "",
  });

  useEffect(() => {
    fetchPeakTimes();
  }, [projectId]);

  const fetchPeakTimes = async () => {
    try {
      const { data, error } = await supabase
        .from("peak_time_definitions")
        .select("*")
        .eq("project_id", projectId)
        .order("time_start");

      if (error) throw error;
      setPeakTimes(data || []);
    } catch (error) {
      console.error("Error fetching peak times:", error);
      toast({
        title: "Fehler",
        description: "Peakzeiten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (peakTime?: PeakTimeDefinition) => {
    if (peakTime) {
      setEditingId(peakTime.id);
      setFormData({
        name: peakTime.name,
        time_start: peakTime.time_start,
        time_end: peakTime.time_end,
        required_agents: peakTime.required_agents,
        applies_to_days: peakTime.applies_to_days,
        active: peakTime.active,
        notes: peakTime.notes || "",
      });
    } else {
      setEditingId(null);
      setFormData({
        name: "",
        time_start: "",
        time_end: "",
        required_agents: 1,
        applies_to_days: [1, 2, 3, 4, 5],
        active: true,
        notes: "",
      });
    }
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name || !formData.time_start || !formData.time_end) {
      toast({
        title: "Fehler",
        description: "Bitte alle Pflichtfelder ausfüllen",
        variant: "destructive",
      });
      return;
    }

    if (formData.applies_to_days.length === 0) {
      toast({
        title: "Fehler",
        description: "Bitte mindestens einen Wochentag auswählen",
        variant: "destructive",
      });
      return;
    }

    try {
      const payload = {
        project_id: projectId,
        ...formData,
      };

      if (editingId) {
        const { error } = await supabase
          .from("peak_time_definitions")
          .update(payload)
          .eq("id", editingId);

        if (error) throw error;

        toast({
          title: "Erfolg",
          description: "Peakzeit wurde aktualisiert",
        });
      } else {
        const { error } = await supabase
          .from("peak_time_definitions")
          .insert(payload);

        if (error) throw error;

        toast({
          title: "Erfolg",
          description: "Peakzeit wurde erstellt",
        });
      }

      setDialogOpen(false);
      fetchPeakTimes();
    } catch (error) {
      console.error("Error saving peak time:", error);
      toast({
        title: "Fehler",
        description: "Peakzeit konnte nicht gespeichert werden",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Peakzeit wirklich löschen?")) return;

    try {
      const { error } = await supabase
        .from("peak_time_definitions")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Peakzeit wurde gelöscht",
      });

      fetchPeakTimes();
    } catch (error) {
      console.error("Error deleting peak time:", error);
      toast({
        title: "Fehler",
        description: "Peakzeit konnte nicht gelöscht werden",
        variant: "destructive",
      });
    }
  };

  const toggleActive = async (id: string, currentActive: boolean) => {
    try {
      const { error } = await supabase
        .from("peak_time_definitions")
        .update({ active: !currentActive })
        .eq("id", id);

      if (error) throw error;

      fetchPeakTimes();
    } catch (error) {
      console.error("Error toggling active:", error);
    }
  };

  const toggleDay = (day: number) => {
    setFormData(prev => ({
      ...prev,
      applies_to_days: prev.applies_to_days.includes(day)
        ? prev.applies_to_days.filter(d => d !== day)
        : [...prev.applies_to_days, day].sort()
    }));
  };

  const formatDays = (days: number[]) => {
    return days.sort().map(d => WEEKDAYS.find(w => w.value === d)?.label).join(", ");
  };

  if (loading) {
    return <div className="flex items-center justify-center p-8">Lädt...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Peakzeiten-Definitionen</h3>
          <p className="text-sm text-muted-foreground">
            Definiere Zeitfenster mit erhöhtem Personalbedarf
          </p>
        </div>
        <Button onClick={() => handleOpenDialog()}>
          <Plus className="w-4 h-4 mr-2" />
          Neue Peakzeit
        </Button>
      </div>

      <div className="grid gap-4">
        {peakTimes.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-center text-muted-foreground">
              Noch keine Peakzeiten definiert. Erstelle die erste Peakzeit, um automatisch Schichten zu generieren.
            </CardContent>
          </Card>
        ) : (
          peakTimes.map((peakTime) => (
            <Card key={peakTime.id} className={!peakTime.active ? "opacity-50" : ""}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-base flex items-center gap-2">
                      {peakTime.name}
                      {!peakTime.active && (
                        <Badge variant="secondary">Inaktiv</Badge>
                      )}
                    </CardTitle>
                    <CardDescription>
                      {formatDays(peakTime.applies_to_days)}
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleActive(peakTime.id, peakTime.active)}
                    >
                      <Switch checked={peakTime.active} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenDialog(peakTime)}
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(peakTime.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-muted-foreground" />
                    <span>
                      {peakTime.time_start.slice(0, 5)} - {peakTime.time_end.slice(0, 5)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-muted-foreground" />
                    <span>{peakTime.required_agents} Agenten</span>
                  </div>
                </div>
                {peakTime.notes && (
                  <p className="mt-2 text-sm text-muted-foreground">{peakTime.notes}</p>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Peakzeit bearbeiten" : "Neue Peakzeit"}
            </DialogTitle>
            <DialogDescription>
              Definiere ein Zeitfenster mit erhöhtem Personalbedarf
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="z.B. Vormittags-Peak"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="time_start">Start *</Label>
                <Input
                  id="time_start"
                  type="time"
                  value={formData.time_start}
                  onChange={(e) => setFormData({ ...formData, time_start: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="time_end">Ende *</Label>
                <Input
                  id="time_end"
                  type="time"
                  value={formData.time_end}
                  onChange={(e) => setFormData({ ...formData, time_end: e.target.value })}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="required_agents">Benötigte Agenten *</Label>
              <Input
                id="required_agents"
                type="number"
                min="1"
                value={formData.required_agents}
                onChange={(e) => setFormData({ ...formData, required_agents: parseInt(e.target.value) || 1 })}
              />
            </div>

            <div>
              <Label>Gilt für Wochentage *</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {WEEKDAYS.map((day) => (
                  <div key={day.value} className="flex items-center space-x-2">
                    <Checkbox
                      id={`day-${day.value}`}
                      checked={formData.applies_to_days.includes(day.value)}
                      onCheckedChange={() => toggleDay(day.value)}
                    />
                    <Label htmlFor={`day-${day.value}`} className="cursor-pointer">
                      {day.label}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="notes">Notizen</Label>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="z.B. Hauptzeit für Kundenanrufe laut Projektgeber"
              />
            </div>

            <div className="flex items-center space-x-2">
              <Switch
                id="active"
                checked={formData.active}
                onCheckedChange={(checked) => setFormData({ ...formData, active: checked })}
              />
              <Label htmlFor="active">Aktiv</Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Abbrechen
            </Button>
            <Button onClick={handleSave}>
              {editingId ? "Aktualisieren" : "Erstellen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
