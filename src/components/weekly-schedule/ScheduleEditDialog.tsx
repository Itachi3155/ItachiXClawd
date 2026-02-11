import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";

interface WeeklySchedule {
  id?: string;
  agent_id: string;
  week_start: string;
  shift_type: 'frueh' | 'mittel' | 'spaet' | 'manuell' | 'nacht' | 'wochenende' | 'bereitschaft' | 'teilzeit_4h' | 'teilzeit_6h';
  break_start: string;
  break_end: string;
  day_off: number;
  shift_start?: string;
  shift_end?: string;
}

interface ScheduleEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentId: string;
  agentName: string;
  weekStart: string;
  existingSchedule?: WeeklySchedule;
  onSave: (schedule: Omit<WeeklySchedule, 'id'>) => void;
}

const SHIFT_OPTIONS = [
  { value: 'frueh', label: 'Frühschicht (08:00 - 16:30)' },
  { value: 'mittel', label: 'Mittelschicht (09:30 - 18:00)' },
  { value: 'spaet', label: 'Spätschicht (11:30 - 20:00)' },
  { value: 'nacht', label: 'Nachtschicht (22:00 - 06:00)' },
  { value: 'wochenende', label: 'Wochenenddienst (08:00 - 20:00)' },
  { value: 'bereitschaft', label: 'Bereitschaftsdienst (flexibel)' },
  { value: 'teilzeit_4h', label: 'Teilzeit 4 Stunden' },
  { value: 'teilzeit_6h', label: 'Teilzeit 6 Stunden' },
  { value: 'manuell', label: 'Manuell (eigene Zeiten)' },
];

const DAY_OFF_OPTIONS = [
  { value: 1, label: 'Montag' },
  { value: 2, label: 'Dienstag' },
  { value: 3, label: 'Mittwoch' },
  { value: 4, label: 'Donnerstag' },
  { value: 5, label: 'Freitag' },
  { value: 6, label: 'Samstag' },
];

const BREAK_DURATION_OPTIONS = [
  { value: 30, label: '30 Minuten' },
  { value: 60, label: '60 Minuten' },
];

export function ScheduleEditDialog({
  open,
  onOpenChange,
  agentId,
  agentName,
  weekStart,
  existingSchedule,
  onSave,
}: ScheduleEditDialogProps) {
  const [shiftType, setShiftType] = useState<'frueh' | 'mittel' | 'spaet' | 'manuell' | 'nacht' | 'wochenende' | 'bereitschaft' | 'teilzeit_4h' | 'teilzeit_6h'>('frueh');
  const [breakStart, setBreakStart] = useState('14:00');
  const [breakDuration, setBreakDuration] = useState(30);
  const [dayOff, setDayOff] = useState(1);
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('16:30');
  const [isValid, setIsValid] = useState(false);

  useEffect(() => {
    if (existingSchedule) {
      setShiftType(existingSchedule.shift_type);
      setBreakStart(existingSchedule.break_start.slice(0, 5));
      setDayOff(existingSchedule.day_off);
      
      if (existingSchedule.shift_start) {
        setShiftStart(existingSchedule.shift_start.slice(0, 5));
      }
      if (existingSchedule.shift_end) {
        setShiftEnd(existingSchedule.shift_end.slice(0, 5));
      }
      
      // Calculate break duration
      const startTime = new Date(`2000-01-01 ${existingSchedule.break_start}`);
      const endTime = new Date(`2000-01-01 ${existingSchedule.break_end}`);
      const duration = (endTime.getTime() - startTime.getTime()) / 1000 / 60;
      setBreakDuration(duration);
    }
  }, [existingSchedule]);

  useEffect(() => {
    // Validate that all required fields are set
    const baseValid = Boolean(shiftType && breakStart && dayOff && breakDuration > 0);
    const manualValid = shiftType !== 'manuell' || Boolean(shiftStart && shiftEnd);
    setIsValid(baseValid && manualValid);
  }, [shiftType, breakStart, dayOff, breakDuration, shiftStart, shiftEnd]);

  const calculateBreakEnd = (start: string, duration: number) => {
    const startTime = new Date(`2000-01-01 ${start}:00`);
    const endTime = new Date(startTime.getTime() + duration * 60 * 1000);
    return endTime.toTimeString().slice(0, 5);
  };

  const handleSave = () => {
    if (!isValid) return;

    const breakEnd = calculateBreakEnd(breakStart, breakDuration);
    
    const schedule: Omit<WeeklySchedule, 'id'> = {
      agent_id: agentId,
      week_start: weekStart,
      shift_type: shiftType,
      break_start: `${breakStart}:00`,
      break_end: `${breakEnd}:00`,
      day_off: dayOff,
      ...(shiftType === 'manuell' && {
        shift_start: `${shiftStart}:00`,
        shift_end: `${shiftEnd}:00`,
      }),
    };

    onSave(schedule);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Schichtplanung für {agentName}</DialogTitle>
        </DialogHeader>
        
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="shift-type">Schichttyp</Label>
            <Select value={shiftType} onValueChange={(value: 'frueh' | 'mittel' | 'spaet' | 'manuell') => setShiftType(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Schicht auswählen" />
              </SelectTrigger>
              <SelectContent>
                {SHIFT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {shiftType === 'manuell' && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="shift-start">Schichtbeginn</Label>
                <Input
                  id="shift-start"
                  type="time"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="shift-end">Schichtende</Label>
                <Input
                  id="shift-end"
                  type="time"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="grid gap-2">
            <Label htmlFor="break-start">Pausenbeginn</Label>
            <Input
              id="break-start"
              type="time"
              value={breakStart}
              onChange={(e) => setBreakStart(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="break-duration">Pausendauer</Label>
            <Select value={breakDuration.toString()} onValueChange={(value) => setBreakDuration(parseInt(value))}>
              <SelectTrigger>
                <SelectValue placeholder="Pausendauer auswählen" />
              </SelectTrigger>
              <SelectContent>
                {BREAK_DURATION_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value.toString()}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="day-off">Freier Tag</Label>
            <Select value={dayOff.toString()} onValueChange={(value) => setDayOff(parseInt(value))}>
              <SelectTrigger>
                <SelectValue placeholder="Freien Tag auswählen" />
              </SelectTrigger>
              <SelectContent>
                {DAY_OFF_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value.toString()}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {breakStart && breakDuration > 0 && (
            <div className="text-sm text-muted-foreground">
              Pausenzeit: {breakStart} - {calculateBreakEnd(breakStart, breakDuration)}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button onClick={handleSave} disabled={!isValid}>
            Speichern
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}