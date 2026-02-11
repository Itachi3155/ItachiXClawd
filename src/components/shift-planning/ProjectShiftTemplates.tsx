import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Save, Edit, Star, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

interface ShiftDefinition {
  name: string;
  start_time: string;
  end_time: string;
  days: number[]; // 1=Mo, 2=Di, 3=Mi, 4=Do, 5=Fr, 6=Sa
}

interface ShiftTemplate {
  id: string;
  name: string;
  description?: string;
  template_data: {
    shifts: ShiftDefinition[];
  };
  created_at: string;
  is_default?: boolean;
}

interface ProjectShiftTemplatesProps {
  projectId: string;
}

export function ProjectShiftTemplates({ projectId }: ProjectShiftTemplatesProps) {
  const { user } = useAuth();
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ShiftTemplate | null>(null);

  // New template form state
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [shifts, setShifts] = useState<ShiftDefinition[]>([
    { name: "Frühschicht", start_time: "08:00", end_time: "16:30", days: [1, 2, 3, 4, 5] },
  ]);

  const weekDays = [
    { value: 1, label: "Mo" },
    { value: 2, label: "Di" },
    { value: 3, label: "Mi" },
    { value: 4, label: "Do" },
    { value: 5, label: "Fr" },
    { value: 6, label: "Sa" },
  ];

  // Validate projectId is a valid UUID
  const isValidUUID = (id: string) => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(id);
  };

  useEffect(() => {
    if (!isValidUUID(projectId)) {
      console.error("Invalid projectId:", projectId);
      toast.error("Ungueltige Projekt-ID");
      setLoading(false);
      return;
    }
    fetchTemplates();
    ensureDefaultTemplate();
  }, [projectId]);

  const ensureDefaultTemplate = async () => {
    try {
      // Check if default template exists
      const { data: existingDefault, error: checkError } = await supabase
        .from("shift_templates")
        .select("id")
        .eq("project_id", projectId)
        .eq("is_default", true)
        .maybeSingle();

      if (checkError) throw checkError;

      // If no default template exists, create one
      if (!existingDefault) {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('id')
          .eq('auth_user_id', user?.id)
          .maybeSingle();

        if (userError || !userData) {
          console.error("Could not get user data for default template creation");
          return;
        }

        const defaultTemplate = {
          name: "Standard-Schichten",
          description: "Automatisch erstellte Standard-Schichtvorlage mit Mo-Fr und Samstags-Schichten",
          project_id: projectId,
          created_by: userData.id,
          is_default: true,
          template_data: {
            shifts: [
              { name: "Frühschicht", start_time: "08:00", end_time: "16:30", days: [1, 2, 3, 4, 5] },
              { name: "Mittelschicht", start_time: "09:30", end_time: "18:00", days: [1, 2, 3, 4, 5] },
              { name: "Spätschicht", start_time: "11:30", end_time: "20:00", days: [1, 2, 3, 4, 5] },
              { name: "Frühschicht Samstag", start_time: "09:00", end_time: "17:00", days: [6] },
              { name: "Spätschicht Samstag", start_time: "12:00", end_time: "20:00", days: [6] },
            ]
          }
        };

        const { error: insertError } = await supabase
          .from("shift_templates")
          .insert(defaultTemplate);

        if (insertError) {
          console.error("Error creating default template:", insertError);
        } else {
          console.log("Default template created successfully");
          fetchTemplates();
        }
      }
    } catch (error) {
      console.error("Error ensuring default template:", error);
    }
  };

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("shift_templates")
        .select("*")
        .eq("project_id", projectId)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) throw error;
      setTemplates((data || []) as any);
    } catch (error) {
      console.error("Error fetching templates:", error);
      toast.error("Fehler beim Laden der Vorlagen");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!templateName.trim()) {
      toast.error("Bitte geben Sie einen Namen ein");
      return;
    }

    if (shifts.length === 0) {
      toast.error("Bitte fügen Sie mindestens eine Schicht hinzu");
      return;
    }

    try {
      // Get the correct user ID from the users table
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user?.id)
        .maybeSingle();

      if (userError) throw userError;
      
      if (!userData) {
        toast.error("Benutzerdaten nicht gefunden");
        return;
      }

      const templateData = {
        name: templateName,
        description: templateDescription,
        project_id: projectId,
        created_by: userData.id, // Use the id from users table
        template_data: {
          shifts: shifts,
        } as any,
      };

      if (editingTemplate) {
        const { error } = await supabase
          .from("shift_templates")
          .update(templateData)
          .eq("id", editingTemplate.id);

        if (error) throw error;
        toast.success("Vorlage aktualisiert");
      } else {
        const { error } = await supabase
          .from("shift_templates")
          .insert(templateData);

        if (error) throw error;
        toast.success("Vorlage erstellt");
      }

      setIsCreateDialogOpen(false);
      setEditingTemplate(null);
      resetForm();
      fetchTemplates();
    } catch (error) {
      console.error("Error saving template:", error);
      toast.error("Fehler beim Speichern der Vorlage");
    }
  };

  const handleDeleteTemplate = async (templateId: string, isDefault: boolean) => {
    if (isDefault) {
      toast.error("Die Standard-Vorlage kann nicht gelöscht werden");
      return;
    }

    if (!confirm("Möchten Sie diese Vorlage wirklich löschen?")) return;

    try {
      const { error } = await supabase
        .from("shift_templates")
        .delete()
        .eq("id", templateId);

      if (error) throw error;
      toast.success("Vorlage gelöscht");
      fetchTemplates();
    } catch (error) {
      console.error("Error deleting template:", error);
      toast.error("Fehler beim Löschen der Vorlage");
    }
  };

  const handleSetAsDefault = async (templateId: string) => {
    if (!confirm("Möchten Sie diese Vorlage als Standard markieren?")) return;

    try {
      // First, unset current default
      await supabase
        .from("shift_templates")
        .update({ is_default: false })
        .eq("project_id", projectId)
        .eq("is_default", true);

      // Then set the new default
      const { error } = await supabase
        .from("shift_templates")
        .update({ is_default: true })
        .eq("id", templateId);

      if (error) throw error;
      toast.success("Standard-Vorlage aktualisiert");
      fetchTemplates();
    } catch (error) {
      console.error("Error setting default template:", error);
      toast.error("Fehler beim Setzen der Standard-Vorlage");
    }
  };

  const handleEditTemplate = (template: ShiftTemplate) => {
    setEditingTemplate(template);
    setTemplateName(template.name);
    setTemplateDescription(template.description || "");
    setShifts(template.template_data?.shifts || [{ name: "Frühschicht", start_time: "08:00", end_time: "16:30", days: [1, 2, 3, 4, 5] }]);
    setIsCreateDialogOpen(true);
  };

  const resetForm = () => {
    setTemplateName("");
    setTemplateDescription("");
    setShifts([{ name: "Frühschicht", start_time: "08:00", end_time: "16:30", days: [1, 2, 3, 4, 5] }]);
  };

  const addShift = () => {
    setShifts([...shifts, { name: "", start_time: "09:00", end_time: "17:00", days: [1, 2, 3, 4, 5] }]);
  };

  const updateShift = (index: number, field: keyof ShiftDefinition, value: any) => {
    const newShifts = [...shifts];
    newShifts[index] = { ...newShifts[index], [field]: value };
    setShifts(newShifts);
  };

  const removeShift = (index: number) => {
    setShifts(shifts.filter((_, i) => i !== index));
  };

  const toggleDay = (shiftIndex: number, day: number) => {
    const shift = shifts[shiftIndex];
    const days = shift.days.includes(day)
      ? shift.days.filter(d => d !== day)
      : [...shift.days, day].sort();
    updateShift(shiftIndex, "days", days);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Schichtvorlagen</CardTitle>
            <CardDescription>
              Projektspezifische Schichtdefinitionen für verschiedene Wochentage
            </CardDescription>
          </div>
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm}>
                <Plus className="h-4 w-4 mr-2" />
                Neue Vorlage
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingTemplate ? "Vorlage bearbeiten" : "Neue Schichtvorlage erstellen"}
                </DialogTitle>
                <DialogDescription>
                  Definieren Sie Schichten mit unterschiedlichen Zeiten für verschiedene Wochentage
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="template-name">Vorlagenname</Label>
                  <Input
                    id="template-name"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="z.B. Standard-Schichten, Samstag-Schichten"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="template-description">Beschreibung (optional)</Label>
                  <Input
                    id="template-description"
                    value={templateDescription}
                    onChange={(e) => setTemplateDescription(e.target.value)}
                    placeholder="z.B. Samstags verkürzte Arbeitszeiten"
                  />
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Schichten</Label>
                    <Button size="sm" variant="outline" onClick={addShift}>
                      <Plus className="h-4 w-4 mr-2" />
                      Schicht hinzufügen
                    </Button>
                  </div>

                  {shifts.map((shift, index) => (
                    <Card key={index}>
                      <CardContent className="pt-6 space-y-4">
                        <div className="flex items-start gap-4">
                          <div className="flex-1 space-y-4">
                            <div className="space-y-2">
                              <Label>Schichtname</Label>
                              <Input
                                value={shift.name}
                                onChange={(e) => updateShift(index, "name", e.target.value)}
                                placeholder="z.B. Frühschicht, Mittelschicht"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <Label>Startzeit</Label>
                                <Input
                                  type="time"
                                  value={shift.start_time}
                                  onChange={(e) => updateShift(index, "start_time", e.target.value)}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Endzeit</Label>
                                <Input
                                  type="time"
                                  value={shift.end_time}
                                  onChange={(e) => updateShift(index, "end_time", e.target.value)}
                                />
                              </div>
                            </div>

                            <div className="space-y-2">
                              <Label>Gilt an folgenden Wochentagen</Label>
                              <div className="flex gap-2">
                                {weekDays.map((day) => (
                                  <Button
                                    key={day.value}
                                    type="button"
                                    size="sm"
                                    variant={shift.days.includes(day.value) ? "default" : "outline"}
                                    onClick={() => toggleDay(index, day.value)}
                                  >
                                    {day.label}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          </div>

                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => removeShift(index)}
                            disabled={shifts.length === 1}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => {
                    setIsCreateDialogOpen(false);
                    setEditingTemplate(null);
                    resetForm();
                  }}>
                    Abbrechen
                  </Button>
                  <Button onClick={handleSaveTemplate}>
                    <Save className="h-4 w-4 mr-2" />
                    Speichern
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-center py-8">Lade Vorlagen...</div>
        ) : templates.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            Keine Vorlagen vorhanden. Erstellen Sie Ihre erste Schichtvorlage.
          </div>
        ) : (
          <div className="space-y-4">
            {templates.map((template) => (
              <Card key={template.id}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-lg">{template.name}</CardTitle>
                          {template.is_default && (
                            <Badge variant="default" className="flex items-center gap-1">
                              <Star className="h-3 w-3 fill-current" />
                              Standard
                            </Badge>
                          )}
                        </div>
                        {template.description && (
                          <CardDescription>{template.description}</CardDescription>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {!template.is_default && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSetAsDefault(template.id)}
                          title="Als Standard markieren"
                        >
                          <Star className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEditTemplate(template)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDeleteTemplate(template.id, template.is_default || false)}
                        disabled={template.is_default}
                        title={template.is_default ? "Standard-Vorlage kann nicht gelöscht werden" : "Vorlage löschen"}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {(template.template_data?.shifts || []).map((shift, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-muted rounded-lg">
                        <div className="flex-1">
                          <div className="font-medium">{shift.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {shift.start_time} - {shift.end_time}
                          </div>
                        </div>
                        <div className="flex gap-1">
                          {weekDays.map((day) => (
                            <div
                              key={day.value}
                              className={`px-2 py-1 text-xs rounded ${
                                shift.days?.includes(day.value)
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-background text-muted-foreground"
                              }`}
                            >
                              {day.label}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
