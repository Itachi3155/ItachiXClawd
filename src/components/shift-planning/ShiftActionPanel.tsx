import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from '@/components/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ShiftTemplate, SHIFT_TEMPLATES } from './ShiftTemplateSelector';
import { CalendarIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';

interface ShiftActionPanelProps {
  templates: ShiftTemplate[];
  projectId: string;
  onAssignShifts: (template: ShiftTemplate, workDays: number[]) => void;
  onSetFreeDays: (days: number[]) => void;
  onOverrideShift: (date: Date, template: ShiftTemplate) => void;
  disabled?: boolean;
  selectedAgentsCount: number;
}

const WEEKDAYS = [
  { id: 1, name: 'Mo', label: 'Montag' },
  { id: 2, name: 'Di', label: 'Dienstag' },
  { id: 3, name: 'Mi', label: 'Mittwoch' },
  { id: 4, name: 'Do', label: 'Donnerstag' },
  { id: 5, name: 'Fr', label: 'Freitag' },
  { id: 6, name: 'Sa', label: 'Samstag' },
  { id: 0, name: 'So', label: 'Sonntag' },
];

export function ShiftActionPanel({
  templates,
  projectId,
  onAssignShifts,
  onSetFreeDays,
  onOverrideShift,
  disabled = false,
  selectedAgentsCount
}: ShiftActionPanelProps) {
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [freeDays, setFreeDays] = useState<number[]>([]);
  const [overrideDate, setOverrideDate] = useState<Date>();
  const [overrideTemplate, setOverrideTemplate] = useState<string>('');
  const [manualMode, setManualMode] = useState(false);
  const [manualStart, setManualStart] = useState('09:00');
  const [manualEnd, setManualEnd] = useState('17:00');
  const [manualName, setManualName] = useState('Manuelle Schicht');

  const toggleWorkDay = (day: number) => {
    setWorkDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    );
  };

  const toggleFreeDay = (day: number) => {
    setFreeDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    );
  };

  const calculateManualHours = (): number => {
    if (!manualStart || !manualEnd) return 0;
    const [startH, startM] = manualStart.split(':').map(Number);
    const [endH, endM] = manualEnd.split(':').map(Number);
    let hours = endH - startH;
    let mins = endM - startM;
    if (mins < 0) { hours--; mins += 60; }
    if (hours < 0) hours += 24;
    return Math.round((hours + mins / 60) * 10) / 10;
  };

  const handleAssignShifts = () => {
    let template: ShiftTemplate;
    
    if (manualMode) {
      template = {
        id: 'manual',
        name: manualName,
        start: manualStart,
        end: manualEnd,
        hours: calculateManualHours(),
        color: 'text-purple-400',
        bgColor: 'bg-purple-500/10',
        borderColor: 'border-purple-500'
      };
    } else {
      const foundTemplate = templates.find(t => t.id === selectedTemplate) || SHIFT_TEMPLATES.find(t => t.id === selectedTemplate);
      if (!foundTemplate) return;
      template = foundTemplate;
    }
    
    if (workDays.length > 0) {
      onAssignShifts(template, workDays);
    }
  };

  const handleSetFreeDays = () => {
    if (freeDays.length > 0) {
      onSetFreeDays(freeDays);
    }
  };

  const handleOverrideShift = () => {
    const template = templates.find(t => t.id === overrideTemplate) || SHIFT_TEMPLATES.find(t => t.id === overrideTemplate);
    if (template && overrideDate) {
      onOverrideShift(overrideDate, template);
    }
  };

  const allTemplates = [...SHIFT_TEMPLATES, ...templates.filter(t => !SHIFT_TEMPLATES.find(st => st.id === t.id))];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Aktionen</h3>
        {selectedAgentsCount > 0 && (
          <span className="text-sm text-muted-foreground">
            {selectedAgentsCount} Agent{selectedAgentsCount > 1 ? 'en' : ''} ausgewählt
          </span>
        )}
      </div>

      <Tabs defaultValue="assign" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="assign">Schicht zuweisen</TabsTrigger>
          <TabsTrigger value="free">Freie Tage</TabsTrigger>
          <TabsTrigger value="override">Überschreiben</TabsTrigger>
        </TabsList>

        <TabsContent value="assign" className="space-y-4 pt-4">
          <div className="flex items-center gap-2 mb-4">
            <Button
              type="button"
              size="sm"
              variant={!manualMode ? 'default' : 'outline'}
              onClick={() => setManualMode(false)}
            >
              Vorlage
            </Button>
            <Button
              type="button"
              size="sm"
              variant={manualMode ? 'default' : 'outline'}
              onClick={() => setManualMode(true)}
            >
              Manuelle Zeiten
            </Button>
          </div>

          {!manualMode && (
            <div className="space-y-2">
              <Label>Schichtvorlage</Label>
              <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                <SelectTrigger>
                  <SelectValue placeholder="Vorlage wählen..." />
                </SelectTrigger>
                <SelectContent>
                  {allTemplates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name} ({template.start} - {template.end})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {manualMode && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Schichtname</Label>
                <Input
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="z.B. Sonderschicht"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Startzeit</Label>
                  <Input
                    type="time"
                    value={manualStart}
                    onChange={(e) => setManualStart(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Endzeit</Label>
                  <Input
                    type="time"
                    value={manualEnd}
                    onChange={(e) => setManualEnd(e.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Dauer: {calculateManualHours()} Stunden
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label>Arbeitstage</Label>
            <div className="flex gap-2 flex-wrap">
              {WEEKDAYS.map((day) => (
                <Button
                  key={day.id}
                  variant={workDays.includes(day.id) ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleWorkDay(day.id)}
                  className="w-12"
                >
                  {day.name}
                </Button>
              ))}
            </div>
          </div>

          <Button
            onClick={handleAssignShifts}
            disabled={
              disabled || 
              workDays.length === 0 || 
              selectedAgentsCount === 0 ||
              (!manualMode && !selectedTemplate) ||
              (manualMode && (!manualStart || !manualEnd || !manualName))
            }
            className="w-full"
          >
            Schichten zuweisen
          </Button>
        </TabsContent>

        <TabsContent value="free" className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>Freie Tage auswählen</Label>
            <div className="flex gap-2 flex-wrap">
              {WEEKDAYS.map((day) => (
                <Button
                  key={day.id}
                  variant={freeDays.includes(day.id) ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleFreeDay(day.id)}
                  className="w-12"
                >
                  {day.name}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Diese Tage werden für die ausgewählten Agenten als frei markiert
            </p>
          </div>

          <Button
            onClick={handleSetFreeDays}
            disabled={disabled || freeDays.length === 0 || selectedAgentsCount === 0}
            className="w-full"
          >
            Als frei markieren
          </Button>
        </TabsContent>

        <TabsContent value="override" className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>Datum</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {overrideDate ? format(overrideDate, 'PPP', { locale: de }) : 'Datum wählen...'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={overrideDate}
                  onSelect={setOverrideDate}
                  locale={de}
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>Schichtvorlage</Label>
            <Select value={overrideTemplate} onValueChange={setOverrideTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Vorlage wählen..." />
              </SelectTrigger>
              <SelectContent>
                {allTemplates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name} ({template.start} - {template.end})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            onClick={handleOverrideShift}
            disabled={disabled || !overrideDate || !overrideTemplate || selectedAgentsCount === 0}
            className="w-full"
          >
            Tag überschreiben
          </Button>
        </TabsContent>
      </Tabs>
    </div>
  );
}
