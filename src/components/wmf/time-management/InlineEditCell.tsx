import { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Check, X, Pencil, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface InlineEditCellProps {
  value: string | null;
  displayValue?: string;
  type?: 'time' | 'number' | 'text';
  onSave: (newValue: string, reason: string) => Promise<void>;
  isAnomaly?: boolean;
  anomalyClassName?: string;
  disabled?: boolean;
  placeholder?: string;
}

export default function InlineEditCell({
  value,
  displayValue,
  type = 'text',
  onSave,
  isAnomaly = false,
  anomalyClassName = '',
  disabled = false,
  placeholder = '-',
}: InlineEditCellProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value || '');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleStartEdit = () => {
    if (disabled) return;
    setEditValue(value || '');
    setReason('');
    setError(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditValue(value || '');
    setReason('');
    setError(null);
  };

  const handleSave = async () => {
    if (reason.length < 10) {
      setError('Bitte geben Sie eine Begründung an (mind. 10 Zeichen)');
      return;
    }

    if (editValue === value) {
      handleCancel();
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await onSave(editValue, reason);
      setIsEditing(false);
      setReason('');
    } catch (err: any) {
      setError(err.message || 'Fehler beim Speichern');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      handleCancel();
    }
  };

  const display = displayValue || value || placeholder;

  if (!isEditing) {
    return (
      <div
        onClick={handleStartEdit}
        className={cn(
          "group flex items-center gap-1 cursor-pointer rounded px-2 py-1 -mx-2 -my-1 transition-colors",
          !disabled && "hover:bg-muted/50",
          isAnomaly && anomalyClassName,
          disabled && "cursor-default"
        )}
      >
        <span className={cn(!value && "text-muted-foreground")}>{display}</span>
        {!disabled && (
          <Pencil className="h-3 w-3 opacity-0 group-hover:opacity-50 transition-opacity" />
        )}
      </div>
    );
  }

  return (
    <Popover open={isEditing} onOpenChange={(open) => !open && handleCancel()}>
      <PopoverTrigger asChild>
        <div className="flex items-center gap-1">
          <Input
            ref={inputRef}
            type={type}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={handleKeyDown}
            className="h-8 w-24"
            disabled={saving}
          />
        </div>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="start">
        <div className="space-y-4">
          <div>
            <Label className="text-sm font-medium">Begründung (Pflichtfeld)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Warum wird dieser Wert geändert?"
              className="mt-1.5"
              rows={2}
              disabled={saving}
            />
            {error && (
              <p className="text-sm text-destructive mt-1">{error}</p>
            )}
          </div>
          
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              disabled={saving}
            >
              <X className="h-4 w-4 mr-1" />
              Abbrechen
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
              ) : (
                <Check className="h-4 w-4 mr-1" />
              )}
              Speichern
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
