import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Search, Users, AlertCircle } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

interface Agent {
  id: string;
  name: string;
  hasConflict: boolean;
  conflictReason?: string;
}

interface AgentMultiSelectProps {
  agents: Agent[];
  totalAgents?: number;
  selectedAgents: string[];
  onSelectionChange: (agentIds: string[]) => void;
  loading?: boolean;
}

export function AgentMultiSelect({
  agents,
  totalAgents,
  selectedAgents,
  onSelectionChange,
  loading = false
}: AgentMultiSelectProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredAgents = agents.filter(agent =>
    agent.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleAgent = (agentId: string) => {
    if (selectedAgents.includes(agentId)) {
      onSelectionChange(selectedAgents.filter(id => id !== agentId));
    } else {
      onSelectionChange([...selectedAgents, agentId]);
    }
  };

  const selectAll = () => {
    onSelectionChange(filteredAgents.map(a => a.id));
  };

  const selectNone = () => {
    onSelectionChange([]);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Users className="h-5 w-5 text-muted-foreground" />
        <h3 className="font-semibold">Agenten auswählen</h3>
        <Badge variant="secondary" className="ml-auto">
          {selectedAgents.length} / {agents.length}
          {totalAgents && totalAgents > agents.length && (
            <span className="text-muted-foreground ml-1">
              ({totalAgents} gesamt)
            </span>
          )}
        </Badge>
      </div>

      {totalAgents && totalAgents > agents.length && (
        <div className="text-sm text-muted-foreground bg-muted p-2 rounded-md flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          {totalAgents - agents.length} Agent(en) im Urlaub (ausgeblendet)
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Agenten suchen..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-8"
        />
      </div>

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={selectAll}
          className="flex-1"
        >
          Alle
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={selectNone}
          className="flex-1"
        >
          Keine
        </Button>
      </div>

      <ScrollArea className="h-[400px] rounded-md border p-4">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredAgents.map((agent) => (
              <div
                key={agent.id}
                className="flex items-center space-x-2 p-2 rounded-md hover:bg-accent cursor-pointer"
                onClick={() => toggleAgent(agent.id)}
              >
                <Checkbox
                  checked={selectedAgents.includes(agent.id)}
                  onCheckedChange={() => toggleAgent(agent.id)}
                />
                <label className="flex-1 cursor-pointer">
                  {agent.name}
                </label>
                {agent.hasConflict && (
                  <Badge variant="destructive" className="text-xs">
                    <AlertCircle className="h-3 w-3 mr-1" />
                    {agent.conflictReason}
                  </Badge>
                )}
              </div>
            ))}
            {filteredAgents.length === 0 && (
              <div className="text-center text-muted-foreground py-8">
                Keine Agenten gefunden
              </div>
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
