import { useState, useMemo, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Users, Calendar, Clock, Loader2, Search } from 'lucide-react';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { useBulkShiftAssignment } from '@/hooks/useBulkShiftAssignment';
import type { ShiftTemplate } from '@/hooks/useBulkShiftAssignment';

interface BulkShiftAssignmentProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  dates: Date[];
  shiftTemplate: ShiftTemplate;
  onSave: () => void;
}

export function BulkShiftAssignment({
  open,
  onOpenChange,
  projectId,
  dates,
  shiftTemplate,
  onSave,
}: BulkShiftAssignmentProps) {
  const [selectedAgents, setSelectedAgents] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const { agents, loading, saving, fetchAgents, saveAssignments } =
    useBulkShiftAssignment(projectId, dates);

  // Fetch agents when dialog opens
  useEffect(() => {
    if (open) {
      fetchAgents();
    } else {
      // Reset state when closing
      setSelectedAgents(new Set());
      setSearchQuery('');
    }
  }, [open, fetchAgents]);

  // Filter agents based on search
  const filteredAgents = useMemo(() => {
    if (!searchQuery.trim()) return agents;
    const query = searchQuery.toLowerCase();
    return agents.filter(a => a.name.toLowerCase().includes(query));
  }, [agents, searchQuery]);

  const availableAgents = useMemo(
    () => filteredAgents.filter(a => !a.hasConflict),
    [filteredAgents]
  );

  const handleAgentToggle = (agentId: string) => {
    const newSelection = new Set(selectedAgents);
    if (newSelection.has(agentId)) {
      newSelection.delete(agentId);
    } else {
      newSelection.add(agentId);
    }
    setSelectedAgents(newSelection);
  };

  const selectAll = () => {
    setSelectedAgents(new Set(availableAgents.map(a => a.id)));
  };

  const deselectAll = () => {
    setSelectedAgents(new Set());
  };

  const handleSave = async () => {
    const success = await saveAssignments(
      Array.from(selectedAgents),
      shiftTemplate
    );
    if (success) {
      onSave();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Bulk-Zuweisung
          </DialogTitle>
          <DialogDescription>
            Weise mehrere Agenten gleichzeitig zu {dates.length} Tag(en) zu
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Statistics Banner */}
          <div className="grid grid-cols-4 gap-3">
            <div className="p-3 bg-muted/50 rounded-lg border">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Clock className="h-4 w-4" />
                Schicht
              </div>
              <div className="font-semibold text-base">{shiftTemplate.name}</div>
              <div className="text-xs text-muted-foreground">
                {shiftTemplate.start} - {shiftTemplate.end}
              </div>
            </div>
            <div className="p-3 bg-muted/50 rounded-lg border">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Calendar className="h-4 w-4" />
                Zeitraum
              </div>
              <div className="font-semibold text-base">{dates.length} Tag(e)</div>
              <div className="text-xs text-muted-foreground truncate">
                {dates[0] && format(dates[0], 'dd.MM', { locale: de })}
                {dates.length > 1 &&
                  ` - ${format(dates[dates.length - 1], 'dd.MM', { locale: de })}`}
              </div>
            </div>
            <div className="p-3 bg-primary/10 rounded-lg border border-primary/20">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Users className="h-4 w-4" />
                Verfügbar
              </div>
              <div className="font-bold text-xl text-primary">{availableAgents.length}</div>
              <div className="text-xs text-muted-foreground">
                von {agents.length} Agenten
              </div>
            </div>
            <div className="p-3 bg-muted/50 rounded-lg border">
              <div className="text-sm text-muted-foreground mb-1">Ausgewählt</div>
              <div className="font-bold text-xl">{selectedAgents.size}</div>
              <div className="text-xs text-muted-foreground">
                {selectedAgents.size > 0
                  ? `${Math.round((selectedAgents.size / availableAgents.length) * 100)}%`
                  : 'Keine'}
              </div>
            </div>
          </div>

          {/* Search and Selection Controls */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Agenten suchen..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">
                  {selectedAgents.size} / {agents.length} ausgewählt
                </Badge>
                <Badge variant="outline" className="text-muted-foreground">
                  {availableAgents.length} verfügbar
                </Badge>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={selectAll}>
                  Alle verfügbar
                </Button>
                <Button variant="ghost" size="sm" onClick={deselectAll}>
                  Keine
                </Button>
              </div>
            </div>
          </div>

          {/* Agent List */}
          <ScrollArea className="h-[420px]">
            <div className="pr-4">
              {loading ? (
                <div className="flex items-center justify-center h-full py-20">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : filteredAgents.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-20 text-center text-muted-foreground">
                  <Users className="h-16 w-16 mb-3 opacity-30" />
                  <p className="text-base font-medium mb-1">
                    {searchQuery
                      ? 'Keine Agenten gefunden'
                      : 'Keine Agenten verfügbar'}
                  </p>
                  <p className="text-sm">
                    {searchQuery
                      ? 'Versuche einen anderen Suchbegriff'
                      : 'Füge Agenten zum Projekt hinzu'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredAgents.map(agent => (
                    <label
                      key={agent.id}
                      className={`flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer ${
                        selectedAgents.has(agent.id)
                          ? 'bg-primary/10 border-primary shadow-sm ring-2 ring-primary/20'
                          : 'hover:bg-muted/50 hover:border-muted-foreground/30 hover:shadow-sm'
                      } ${agent.hasConflict ? 'opacity-50 cursor-not-allowed bg-muted/20' : ''}`}
                    >
                      <Checkbox
                        checked={selectedAgents.has(agent.id)}
                        onCheckedChange={() => handleAgentToggle(agent.id)}
                        disabled={agent.hasConflict}
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate text-sm">{agent.name}</div>
                        {agent.hasConflict && (
                          <div className="text-xs text-destructive flex items-center gap-1 mt-1">
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-destructive" />
                            {agent.conflictReason}
                          </div>
                        )}
                      </div>
                      {selectedAgents.has(agent.id) && !agent.hasConflict && (
                        <div className="flex-shrink-0 w-2 h-2 rounded-full bg-primary" />
                      )}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Abbrechen
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || selectedAgents.size === 0}
          >
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {selectedAgents.size > 0
              ? `${selectedAgents.size} Agent(en) zuweisen`
              : 'Agenten auswählen'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
