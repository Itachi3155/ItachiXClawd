import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Edit2, Trash2, Clock, Users, Calendar as CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface DailyAdjustment {
  id: string;
  project_id: string;
  date: string;
  time_start: string;
  time_end: string;
  adjusted_required_agents: number;
  reason: string;
  created_at: string;
}

interface PeakTimeDefinition {
  id: string;
  name: string;
  time_start: string;
  time_end: string;
  required_agents: number;
}

interface DailyAdjustmentsManagerProps {
  projectId: string;
}

export function DailyAdjustmentsManager({ projectId }: DailyAdjustmentsManagerProps) {
  const { toast } = useToast();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [peakTimes, setPeakTimes] = useState<PeakTimeDefinition[]>([]);
  const [adjustments, setAdjustments] = useState<DailyAdjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedPeakTime, setSelectedPeakTime] = useState<PeakTimeDefinition | null>(null);
  
  // Form state
  const [formData, setFormData] = useState({
    adjusted_required_agents: 1,
    reason: "",
  });

  useEffect(() => {
    fetchData();
  }, [projectId, selectedDate]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const dayOfWeek = selectedDate.getDay() === 0 ? 7 : selectedDate.getDay();

      // Fetch peak times for this day
      const { data: peakData, error: peakError } = await supabase
        .from("peak_time_definitions")
        .select("*")
        .eq("project_id", projectId)
        .eq("active", true)
        .contains("applies_to_days", [dayOfWeek])
        .order("time_start");

      if (peakError) throw peakError;

      // Fetch adjustments for this day
      const { data: adjData, error: adjError } = await supabase
        .from("daily_shift_adjustments")
        .select("*")
        .eq("project_id", projectId)
        .eq("date", dateStr)
        .order("time_start");

      if (adjError) throw adjError;

      setPeakTimes(peakData || []);
      setAdjustments(adjData || []);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (peakTime: PeakTimeDefinition) => {
    const existingAdjustment = adjustments.find(
      a => a.time_start === peakTime.time_start && a.time_end === peakTime.time_end
    );

    setSelectedPeakTime(peakTime);
    setFormData({
      adjusted_required_agents: existingAdjustment?.adjusted_required_agents || peakTime.required_agents,
      reason: existingAdjustment?.reason || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!selectedPeakTime) return;

    if (!formData.reason.trim()) {
      toast({
        title: "Fehler",
        description: "Bitte einen Grund für die Anpassung angeben",
        variant: "destructive",
      });
      return;
    }

    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const payload = {
        project_id: projectId,
        date: dateStr,
        time_start: selectedPeakTime.time_start,
        time_end: selectedPeakTime.time_end,
        adjusted_required_agents: formData.adjusted_required_agents,
        reason: formData.reason,
      };

      const { error } = await supabase
        .from("daily_shift_adjustments")
        .upsert(payload, {
          onConflict: "project_id,date,time_start,time_end"
        });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Anpassung wurde gespeichert",
      });

      setDialogOpen(false);
      fetchData();
    } catch (error) {
      console.error("Error saving adjustment:", error);
      toast({
        title: "Fehler",
        description: "Anpassung konnte nicht gespeichert werden",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (adjustment: DailyAdjustment) => {
    if (!confirm("Anpassung wirklich entfernen?")) return;

    try {
      const { error } = await supabase
        .from("daily_shift_adjustments")
        .delete()
        .eq("id", adjustment.id);

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Anpassung wurde entfernt",
      });

      fetchData();
    } catch (error) {
      console.error("Error deleting adjustment:", error);
      toast({
        title: "Fehler",
        description: "Anpassung konnte nicht entfernt werden",
        variant: "destructive",
      });
    }
  };

  const getAdjustmentForPeakTime = (peakTime: PeakTimeDefinition) => {
    return adjustments.find(
      a => a.time_start === peakTime.time_start && a.time_end === peakTime.time_end
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="text-base">Datum auswählen</CardTitle>
        </CardHeader>
        <CardContent>
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={(date) => date && setSelectedDate(date)}
            locale={de}
            className={cn("rounded-md border pointer-events-auto")}
          />
        </CardContent>
      </Card>

      <div className="lg:col-span-2 space-y-4">
        <div>
          <h3 className="text-lg font-semibold">
            Anpassungen für {format(selectedDate, "EEEE, dd.MM.yyyy", { locale: de })}
          </h3>
          <p className="text-sm text-muted-foreground">
            Passe die benötigte Anzahl an Agenten für einzelne Zeitfenster an
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-8">Lädt...</div>
        ) : peakTimes.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-center text-muted-foreground">
              Für diesen Wochentag sind keine Peakzeiten definiert.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {peakTimes.map((peakTime) => {
              const adjustment = getAdjustmentForPeakTime(peakTime);
              const isAdjusted = !!adjustment;
              const displayAgents = adjustment?.adjusted_required_agents || peakTime.required_agents;

              return (
                <Card key={peakTime.id} className={isAdjusted ? "border-orange-500" : ""}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <CardTitle className="text-base flex items-center gap-2">
                          {peakTime.name}
                          {isAdjusted && (
                            <Badge variant="secondary" className="bg-orange-500/10 text-orange-700 dark:text-orange-400">
                              Angepasst
                            </Badge>
                          )}
                        </CardTitle>
                        <CardDescription className="flex items-center gap-4">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {peakTime.time_start.slice(0, 5)} - {peakTime.time_end.slice(0, 5)}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {displayAgents} Agenten
                            {isAdjusted && (
                              <span className="text-muted-foreground">
                                (Standard: {peakTime.required_agents})
                              </span>
                            )}
                          </span>
                        </CardDescription>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDialog(peakTime)}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        {isAdjusted && adjustment && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(adjustment)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  {adjustment && (
                    <CardContent>
                      <p className="text-sm">
                        <span className="font-medium">Grund:</span> {adjustment.reason}
                      </p>
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schichtbesetzung anpassen</DialogTitle>
            <DialogDescription>
              {selectedPeakTime?.name} ({selectedPeakTime?.time_start.slice(0, 5)} - {selectedPeakTime?.time_end.slice(0, 5)})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="adjusted_agents">Benötigte Agenten</Label>
              <Input
                id="adjusted_agents"
                type="number"
                min="1"
                value={formData.adjusted_required_agents}
                onChange={(e) => setFormData({ ...formData, adjusted_required_agents: parseInt(e.target.value) || 1 })}
              />
              <p className="text-sm text-muted-foreground mt-1">
                Standard: {selectedPeakTime?.required_agents} Agenten
              </p>
            </div>

            <div>
              <Label htmlFor="reason">Grund für Anpassung *</Label>
              <Textarea
                id="reason"
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                placeholder="z.B. Kampagne, Krankheitswelle, Sonderaktion"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Abbrechen
            </Button>
            <Button onClick={handleSave}>
              Speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
