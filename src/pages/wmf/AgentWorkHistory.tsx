import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useAgentWorkData } from '@/hooks/useAgentWorkData';
import { AgentWorkStatsDisplay } from '@/components/agent-work/AgentWorkStats';
import { AgentWorkDataTable } from '@/components/agent-work/AgentWorkDataTable';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';

interface Agent {
  id: string;
  name: string;
}

export default function AgentWorkHistory() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [projectName, setProjectName] = useState<string>('');
  const [projectLoading, setProjectLoading] = useState(true);

  // Calculate date range from selected month - memoized to prevent infinite re-renders
  const dateRange = useMemo(() => {
    if (!selectedMonth) {
      const now = new Date();
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0)
      };
    }
    const [year, month] = selectedMonth.split('-').map(Number);
    return {
      start: new Date(year, month - 1, 1),
      end: new Date(year, month, 0)
    };
  }, [selectedMonth]);

  // Use the central hook for agent work data
  const { workSessions, stats, monthlyContractData, loading: dataLoading, refetch } = useAgentWorkData(
    selectedAgent || null,
    projectId || null,
    dateRange
  );

  useEffect(() => {
    if (projectId) {
      fetchProject();
      fetchAgents();
    }
  }, [projectId]);

  // Set default month on mount
  useEffect(() => {
    if (!selectedMonth) {
      const now = new Date();
      setSelectedMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
    }
  }, []);

  const fetchProject = async () => {
    setProjectLoading(true);
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('name')
        .eq('id', projectId)
        .single();

      if (error) throw error;
      setProjectName(data.name);
    } catch (error) {
      console.error('Error fetching project:', error);
      toast.error('Fehler beim Laden des Projekts');
    } finally {
      setProjectLoading(false);
    }
  };

  const fetchAgents = async () => {
    try {
      const { data, error } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!project_agents_agent_id_fkey (
            id,
            name
          )
        `)
        .eq('project_id', projectId);

      if (error) throw error;

      const agentList = data.map((item: any) => ({
        id: item.users.id,
        name: item.users.name
      })).sort((a, b) => a.name.localeCompare(b.name));

      setAgents(agentList);
      if (agentList.length > 0 && !selectedAgent) {
        setSelectedAgent(agentList[0].id);
      }
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast.error('Fehler beim Laden der Agenten');
    }
  };

  const getMonthOptions = () => {
    const options = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
      options.push({ value, label });
    }
    return options;
  };

  if (projectLoading) {
    return (
      <DashboardLayout>
        <LoadingSpinner text="Lade Projekt..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Arbeitszeit-Historie</h1>
            <p className="text-muted-foreground">{projectName}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-2 block">Agent</label>
            <Select value={selectedAgent} onValueChange={setSelectedAgent}>
              <SelectTrigger>
                <SelectValue placeholder="Agent auswählen" />
              </SelectTrigger>
              <SelectContent>
                {agents.map((agent) => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Monat</label>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger>
                <SelectValue placeholder="Monat auswählen" />
              </SelectTrigger>
              <SelectContent>
                {getMonthOptions().map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Agent Work Data */}
        {selectedAgent && selectedMonth ? (
          <>
            {dataLoading ? (
              <LoadingSpinner text="Lade Arbeitsdaten..." />
            ) : (
              <>
                {/* Statistics */}
                <AgentWorkStatsDisplay 
                  stats={stats}
                  monthlyContractData={monthlyContractData}
                  agentName={agents.find(a => a.id === selectedAgent)?.name}
                />

                {/* Work Sessions Table */}
                <AgentWorkDataTable 
                  sessions={workSessions}
                  showStatus={true}
                />
              </>
            )}
          </>
        ) : (
          <div className="text-center text-muted-foreground py-12">
            Bitte wählen Sie einen Agenten und einen Monat aus
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
