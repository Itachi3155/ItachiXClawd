import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ShiftTemplate } from './ShiftTemplateSelector';
import { Clock, Save, X } from 'lucide-react';
import { toast } from 'sonner';

interface ShiftTemplateEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: ShiftTemplate;
  onSave: (template: ShiftTemplate) => void;
}

export function ShiftTemplateEditor({
  open,
  onOpenChange,
  template,
  onSave
}: ShiftTemplateEditorProps) {
  const [name, setName] = useState(template.name);
  const [start, setStart] = useState(template.start);
  const [end, setEnd] = useState(template.end);
  const [saving, setSaving] = useState(false);

  const calculateHours = (startTime: string, endTime: string): number => {
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);
    
    let totalMinutes = (endHour * 60 + endMin) - (startHour * 60 + startMin);
    
    // Handle overnight shifts
    if (totalMinutes < 0) {
      totalMinutes += 24 * 60;
    }
    
    return Math.round((totalMinutes / 60) * 10) / 10; // Round to 1 decimal
  };

  const handleSave = () => {
    if (!start || !end) {
      toast.error('Bitte alle Felder ausfüllen');
      return;
    }

    const hours = calculateHours(start, end);

    if (hours <= 0 || hours > 24) {
      toast.error('Ungültige Schichtdauer');
      return;
    }

    const updatedTemplate: ShiftTemplate = {
      ...template,
      name,
      start,
      end,
      hours
    };

    setSaving(true);
    onSave(updatedTemplate);
    setSaving(false);
    onOpenChange(false);
  };

  const hours = calculateHours(start, end);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Schichtvorlage bearbeiten
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="name">Schichtname</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z.B. Frühschicht"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start">Beginn</Label>
              <Input
                id="start"
                type="time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="end">Ende</Label>
              <Input
                id="end"
                type="time"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </div>
          </div>

          <div className="p-3 bg-muted rounded-lg">
            <div className="text-sm font-semibold mb-1">Berechnete Arbeitszeit:</div>
            <div className="text-2xl font-bold text-primary">{hours}h</div>
            {hours > 0 && hours <= 24 && (
              <div className="text-xs text-muted-foreground mt-1">
                {start} - {end}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            <X className="h-4 w-4 mr-2" />
            Abbrechen
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Speichert...' : 'Speichern'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
