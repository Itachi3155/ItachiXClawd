import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Sparkles, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { useAgentDistribution } from '@/hooks/useAgentDistribution';
import { AgentCountsConfig } from './AgentCountsConfig';
import { executeAutoFill } from '@/lib/utils/autoFillLogic';

interface ShiftTemplate {
  id: string;
  name: string;
  template_data: any;
  is_default?: boolean;
}

interface AutoFillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  weekStart: Date;
  onComplete: () => void;
}

export function AutoFillDialog({ open, onOpenChange, projectId, weekStart, onComplete }: AutoFillDialogProps) {
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("default");
  const [result, setResult] = useState<{ assigned: number; overwritten: number; } | null>(null);

  const { totalAgents, agentCounts, setAgentCounts, fetchAgentCount, fetchAvailableAgents } = useAgentDistribution({ projectId, selectedTemplateId, templates });

  useEffect(() => {
    if (open) {
      fetchTemplates();
      fetchAgentCount();
      fetchAvailableAgents();
      setResult(null);
      setProgress(0);
      setProcessing(false);
    }
  }, [open, projectId]);

  const fetchTemplates = async () => {
    try {
      const { data, error } = await supabase.from("shift_templates").select("*").eq("project_id", projectId).order("is_default", { ascending: false });
      if (error) throw error;
      setTemplates((data || []) as any);
      const defaultTpl = (data || []).find((t: any) => t.is_default);
      if (defaultTpl && (!selectedTemplateId || selectedTemplateId === 'default')) setSelectedTemplateId(defaultTpl.id);
    } catch (error) {
      console.error("Error fetching templates:", error);
    }
  };

  const handleAutoFill = async () => {
    setProcessing(true);
    setProgress(0);
    setResult(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: currentUserData } = await supabase.from('users').select('id').eq('auth_user_id', user?.id).single();
      const currentUserId = currentUserData?.id;
      if (!currentUserId) throw new Error('User not found');
      const result = await executeAutoFill(projectId, weekStart, agentCounts, selectedTemplateId, templates, currentUserId, setProgress);
      setResult(result);
      toast.success(`${result.assigned} Schichten zugewiesen`);
      setTimeout(() => { onComplete(); onOpenChange(false); }, 2000);
    } catch (error: any) {
      console.error('Error in auto-fill:', error);
      toast.error(error.message || 'Fehler beim automatischen Zuweisen');
    } finally {
      setProcessing(false);
    }
  };

  const totalWeekdayShifts = Object.values(agentCounts.weekdayShifts).reduce((sum, count) => sum + count, 0);
  const saturdayWorkers = agentCounts.saturdayConfig.sixDayWorkers + agentCounts.saturdayConfig.fiveDayWorkers;
  const regularWorkers = totalWeekdayShifts - saturdayWorkers;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" />Auto-Fill: Schichten automatisch zuweisen</DialogTitle>
          <DialogDescription>Wähle eine Vorlage und passe die Verteilung an. Die Schichten werden automatisch für die Woche {format(weekStart, 'dd.MM.yyyy')} zugewiesen.</DialogDescription>
        </DialogHeader>
        {!result ? (
          <div className="space-y-6 py-4">
            <div><Label>Schichtvorlage auswählen</Label><Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}><SelectTrigger className="mt-1.5"><SelectValue placeholder="Vorlage auswählen" /></SelectTrigger><SelectContent>{templates.map((template) => (<SelectItem key={template.id} value={template.id}>{template.name} {template.is_default && '(Standard)'}</SelectItem>))}</SelectContent></Select></div>
            <Alert><AlertCircle className="h-4 w-4" /><AlertDescription><div className="font-semibold mb-1">Verfügbare Agenten: {totalAgents}</div><div className="text-xs">Benötigt (Wochenschichten): {totalWeekdayShifts} • Mo-Fr: {regularWorkers} • Samstag (6T): {agentCounts.saturdayConfig.sixDayWorkers} • Samstag (5T): {agentCounts.saturdayConfig.fiveDayWorkers}</div></AlertDescription></Alert>
            <AgentCountsConfig agentCounts={agentCounts} onUpdate={setAgentCounts} />
            {processing && (<div className="space-y-2"><div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Fortschritt</span><span className="font-semibold">{progress}%</span></div><Progress value={progress} className="h-2" /></div>)}
          </div>
        ) : (
          <div className="py-8"><div className="text-center space-y-4"><div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center"><CheckCircle2 className="h-8 w-8 text-green-600" /></div><div><h3 className="text-lg font-semibold">Erfolgreich zugewiesen!</h3><p className="text-sm text-muted-foreground mt-1">{result.assigned} Schichten wurden erstellt</p></div></div></div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={processing}>Abbrechen</Button>
          {!result && (<Button onClick={handleAutoFill} disabled={processing || totalWeekdayShifts > totalAgents}>{processing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Wird zugewiesen...</> : <><Sparkles className="mr-2 h-4 w-4" />Automatisch zuweisen</>}</Button>)}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
