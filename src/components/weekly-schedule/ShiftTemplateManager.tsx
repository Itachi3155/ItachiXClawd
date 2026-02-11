import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Save, Trash2, Copy, Plus } from "lucide-react";
import { format } from "date-fns";
import { de } from "date-fns/locale";

interface ShiftTemplate {
  id: string;
  name: string;
  description: string;
  template_data: any;
  created_at: string;
}

interface ShiftTemplateManagerProps {
  projectId: string;
  onApplyTemplate?: (templateData: any) => void;
  currentSchedules?: any[];
}

export function ShiftTemplateManager({
  projectId,
  onApplyTemplate,
  currentSchedules = []
}: ShiftTemplateManagerProps) {
  const { toast } = useToast();
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateDescription, setNewTemplateDescription] = useState("");
  const [tableExists, setTableExists] = useState(true);

  useEffect(() => {
    fetchTemplates();
  }, [projectId]);

  const fetchTemplates = async () => {
    // Skip if table doesn't exist
    if (!tableExists) return;
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("shift_templates" as any)
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });

      if (error) {
        // Check if error is due to table not existing
        if (error.code === 'PGRST205') {
          console.log('Shift templates table not yet created, feature will be hidden');
          setTableExists(false);
          return;
        }
        throw error;
      }
      setTemplates((data || []) as unknown as ShiftTemplate[]);
    } catch (error: any) {
      console.error('Error fetching templates:', error);
      toast({
        title: "Fehler",
        description: "Vorlagen konnten nicht geladen werden.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const saveCurrentAsTemplate = async () => {
    if (!newTemplateName.trim()) {
      toast({
        title: "Fehler",
        description: "Bitte geben Sie einen Namen ein.",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Nicht angemeldet");

      const { data: userRecord } = await supabase
        .from("users")
        .select("id")
        .eq("auth_user_id", userData.user.id)
        .single();

      const { error } = await supabase.from("shift_templates" as any).insert({
        name: newTemplateName,
        description: newTemplateDescription,
        project_id: projectId,
        created_by: userRecord?.id,
        template_data: { schedules: currentSchedules },
      });

      if (error) throw error;

      toast({
        title: "Erfolg",
        description: "Vorlage wurde gespeichert.",
      });

      setCreateDialogOpen(false);
      setNewTemplateName("");
      setNewTemplateDescription("");
      fetchTemplates();
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: error.message || "Vorlage konnte nicht gespeichert werden.",
        variant: "destructive",
      });
    }
  };

  const applyTemplate = (template: ShiftTemplate) => {
    onApplyTemplate?.(template.template_data);
    toast({
      title: "Vorlage angewendet",
      description: `Die Vorlage "${template.name}" wurde angewendet.`,
    });
  };

  const deleteTemplate = async (templateId: string) => {
    try {
      const { error } = await supabase
        .from("shift_templates" as any)
        .delete()
        .eq("id", templateId);

      if (error) throw error;

      toast({
        title: "Gelöscht",
        description: "Vorlage wurde gelöscht.",
      });
      fetchTemplates();
    } catch (error: any) {
      toast({
        title: "Fehler",
        description: "Vorlage konnte nicht gelöscht werden.",
        variant: "destructive",
      });
    }
  };

  // Don't render if table doesn't exist
  if (!tableExists) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Schichtvorlagen</CardTitle>
          <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-2" />
                Vorlage erstellen
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Neue Vorlage erstellen</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <label className="text-sm font-medium">Name</label>
                  <Input
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    placeholder="z.B. Standardwoche"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Beschreibung</label>
                  <Textarea
                    value={newTemplateDescription}
                    onChange={(e) => setNewTemplateDescription(e.target.value)}
                    placeholder="Optionale Beschreibung..."
                  />
                </div>
                <Button onClick={saveCurrentAsTemplate} className="w-full">
                  <Save className="h-4 w-4 mr-2" />
                  Speichern
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-center py-8 text-muted-foreground">
            Lade Vorlagen...
          </div>
        ) : templates.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            Noch keine Vorlagen vorhanden
          </div>
        ) : (
          <div className="space-y-3">
            {templates.map((template) => (
              <div
                key={template.id}
                className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 transition-colors"
              >
                <div className="flex-1">
                  <div className="font-medium">{template.name}</div>
                  {template.description && (
                    <div className="text-sm text-muted-foreground mt-1">
                      {template.description}
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground mt-1">
                    Erstellt: {format(new Date(template.created_at), "dd.MM.yyyy HH:mm", { locale: de })}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => applyTemplate(template)}
                  >
                    <Copy className="h-4 w-4 mr-1" />
                    Anwenden
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => deleteTemplate(template.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}