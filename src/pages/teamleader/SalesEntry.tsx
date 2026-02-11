import { useState, useEffect, useCallback } from "react";
import { startOfMonth, format } from "date-fns";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ChevronUp, Plus, User, Phone, Target, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";

interface Agent {
  id: string;
  name: string;
}

interface SalesEntry {
  id: string;
  date: string;
  calls: number;
  sales: number;
  cancellations: number;
  netto: number;
  ncr: number;
}

interface AgentSalesData {
  agent: Agent;
  freenet: SalesEntry[];
  klarmobil: SalesEntry[];
}

export default function SalesEntry() {
  const { user } = useAuth();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentSalesData, setAgentSalesData] = useState<AgentSalesData[]>([]);
  const [expandedAgents, setExpandedAgents] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<any[]>([]);
  const [isAddDateDialogOpen, setIsAddDateDialogOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<{ agentId: string; category: string } | null>(null);
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [savingChanges, setSavingChanges] = useState<Set<string>>(new Set());
  const [changeTimers, setChangeTimers] = useState<Map<string, NodeJS.Timeout>>(new Map());
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
  const [availableMonths, setAvailableMonths] = useState<{value: string, label: string, date: Date}[]>([]);
  const [monthStats, setMonthStats] = useState({
    totalFreenetCalls: 0,
    totalKlarmobilCalls: 0,
    totalFreenetNetto: 0,
    totalKlarmobilNetto: 0
  });

  useEffect(() => {
    fetchAvailableMonths();
  }, [user]);

  useEffect(() => {
    if (availableMonths.length > 0) {
      fetchData();
    }
  }, [user, selectedMonth, availableMonths]);

  const fetchAvailableMonths = async () => {
    if (!user?.id) return;

    try {
      const { data: agentsData, error: agentsError } = await supabase.rpc('get_agents_for_teamleader');
      if (agentsError) throw agentsError;

      if (!agentsData || agentsData.length === 0) {
        setAvailableMonths([]);
        return;
      }

      const agentIds = agentsData.map(agent => agent.agent_id);

      const { data: salesData, error: salesError } = await supabase
        .from('sales')
        .select('date')
        .in('agent_id', agentIds)
        .order('date', { ascending: false });

      if (salesError) throw salesError;

      const monthsSet = new Set<string>();
      salesData?.forEach(sale => {
        const monthKey = format(new Date(sale.date), 'yyyy-MM');
        monthsSet.add(monthKey);
      });

      // Always add current month
      const currentMonthKey = format(new Date(), 'yyyy-MM');
      monthsSet.add(currentMonthKey);

      const months = Array.from(monthsSet)
        .sort((a, b) => b.localeCompare(a))
        .map(monthKey => {
          const date = new Date(monthKey + '-01');
          return {
            value: monthKey,
            label: format(date, 'MMMM yyyy'),
            date: date
          };
        });

      setAvailableMonths(months);

      if (months.length > 0 && !selectedMonth) {
        setSelectedMonth(months[0].date);
      }
    } catch (error) {
      console.error('Error fetching available months:', error);
    }
  };

  const fetchData = async () => {
    if (!user?.id) return;

    try {
      setLoading(true);

      // Get current user
      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!currentUser) throw new Error('User not found');

      // Get teamleader's projects
      const { data: teamleaderProjects } = await supabase
        .from('project_teamleaders')
        .select('project_id, projects(*)')
        .eq('teamleader_id', currentUser.id);

      const projectIds = teamleaderProjects?.map(tp => tp.project_id) || [];
      
      if (projectIds.length === 0) {
        setProjects([]);
        setAgents([]);
        setAgentSalesData([]);
        return;
      }

      setProjects(teamleaderProjects?.map(tp => tp.projects).filter(Boolean) || []);

      // Get agents using RPC function
      const { data: teamAgents, error: agentsError } = await supabase
        .rpc('get_agents_for_teamleader');

      if (agentsError) throw agentsError;

      const agentsList = (teamAgents || []).map(agent => ({
        id: agent.agent_id,
        name: agent.agent_name
      }));

      setAgents(agentsList);

      // Get sales data for these projects filtered by selected month
      const monthStart = format(startOfMonth(selectedMonth), 'yyyy-MM-dd');
      const monthEnd = format(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0), 'yyyy-MM-dd');

      const { data: salesResult } = await supabase
        .from('sales')
        .select('*')
        .in('project_id', projectIds)
        .gte('date', monthStart)
        .lte('date', monthEnd)
        .order('date', { ascending: false });

      // Group sales by agent and category
      const groupedData: AgentSalesData[] = agentsList.map(agent => {
        const agentSales = salesResult?.filter(s => s.agent_id === agent.id) || [];
        
        const freenetSales = agentSales
          .filter(s => s.category === 'freenet')
          .map(s => {
            const netto = s.sales - s.cancellations;
            const ncr = s.calls > 0 ? (netto / s.calls) * 100 : 0;
            return {
              id: s.id,
              date: s.date,
              calls: s.calls,
              sales: s.sales,
              cancellations: s.cancellations,
              netto,
              ncr
            };
          });

        const klarmobilSales = agentSales
          .filter(s => s.category === 'klarmobil')
          .map(s => {
            const netto = s.sales - s.cancellations;
            const ncr = s.calls > 0 ? (netto / s.calls) * 100 : 0;
            return {
              id: s.id,
              date: s.date,
              calls: s.calls,
              sales: s.sales,
              cancellations: s.cancellations,
              netto,
              ncr
            };
          });

        return {
          agent,
          freenet: freenetSales,
          klarmobil: klarmobilSales
        };
      });

      setAgentSalesData(groupedData);

      // Calculate month statistics
      const stats = salesResult?.reduce((acc, sale) => {
        const netto = sale.sales - sale.cancellations;
        if (sale.category === 'freenet') {
          return {
            ...acc,
            totalFreenetCalls: acc.totalFreenetCalls + sale.calls,
            totalFreenetNetto: acc.totalFreenetNetto + netto
          };
        } else if (sale.category === 'klarmobil') {
          return {
            ...acc,
            totalKlarmobilCalls: acc.totalKlarmobilCalls + sale.calls,
            totalKlarmobilNetto: acc.totalKlarmobilNetto + netto
          };
        }
        return acc;
      }, {
        totalFreenetCalls: 0,
        totalKlarmobilCalls: 0,
        totalFreenetNetto: 0,
        totalKlarmobilNetto: 0
      }) || {
        totalFreenetCalls: 0,
        totalKlarmobilCalls: 0,
        totalFreenetNetto: 0,
        totalKlarmobilNetto: 0
      };

      setMonthStats(stats);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleAgent = (agentId: string) => {
    setExpandedAgents(prev => {
      const newSet = new Set(prev);
      if (newSet.has(agentId)) {
        newSet.delete(agentId);
      } else {
        newSet.add(agentId);
      }
      return newSet;
    });
  };

  const updateValue = useCallback(async (
    salesId: string,
    field: 'calls' | 'sales' | 'cancellations',
    currentValue: number,
    increment: number,
    agentId: string
  ) => {
    const newValue = Math.max(0, currentValue + increment);

    // Optimistically update UI with recalculated NCR
    setAgentSalesData(prev => prev.map(agentData => {
      if (agentData.agent.id !== agentId) return agentData;

      const updateEntry = (entry: SalesEntry) => {
        if (entry.id !== salesId) return entry;
        
        const updatedEntry = { ...entry, [field]: newValue };
        const calls = field === 'calls' ? newValue : entry.calls;
        const sales = field === 'sales' ? newValue : entry.sales;
        const cancellations = field === 'cancellations' ? newValue : entry.cancellations;
        const netto = sales - cancellations;
        const ncr = calls > 0 ? (netto / calls) * 100 : 0;

        return {
          ...updatedEntry,
          netto,
          ncr
        };
      };

      return {
        ...agentData,
        freenet: agentData.freenet.map(updateEntry),
        klarmobil: agentData.klarmobil.map(updateEntry)
      };
    }));

    // Clear existing timer for this sale
    const existingTimer = changeTimers.get(salesId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    // Set new timer for auto-save
    const timer = setTimeout(async () => {
      try {
        setSavingChanges(prev => new Set(prev).add(salesId));

        const { error } = await supabase
          .from('sales')
          .update({ [field]: newValue })
          .eq('id', salesId);

        if (error) throw error;

        // After 5 minutes, send notification
        setTimeout(async () => {
          const { data: currentUser } = await supabase
            .from('users')
            .select('id, name')
            .eq('auth_user_id', user?.id)
            .single();

          if (currentUser) {
            await supabase.rpc('create_notification', {
              p_agent_id: agentId,
              p_type: 'sales_updated',
              p_title: 'Verkaufsdaten aktualisiert',
              p_message: 'Deine Verkaufsdaten wurden vom Teamleiter aktualisiert.',
              p_created_by_name: currentUser.name,
              p_created_by_role: 'TEAMLEADER'
            });
          }
        }, 5 * 60 * 1000); // 5 minutes

        setSavingChanges(prev => {
          const newSet = new Set(prev);
          newSet.delete(salesId);
          return newSet;
        });
      } catch (error) {
        console.error('Error saving:', error);
        toast({
          title: "Fehler",
          description: "Änderungen konnten nicht gespeichert werden",
          variant: "destructive"
        });
        // Revert on error
        await fetchData();
      }
    }, 1000); // 1 second debounce

    setChangeTimers(prev => new Map(prev).set(salesId, timer));
  }, [changeTimers, user]);

  const handleAddNewDate = async () => {
    if (!selectedAgent || !newDate) return;

    try {
      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user?.id)
        .single();

      if (!currentUser) throw new Error('User not found');

      const firstProject = projects[0];
      if (!firstProject) throw new Error('No project found');

      const { error } = await supabase
        .from('sales')
        .insert({
          project_id: firstProject.id,
          agent_id: selectedAgent.agentId,
          category: selectedAgent.category,
          calls: 0,
          sales: 0,
          cancellations: 0,
          date: newDate,
          created_by: currentUser.id,
          teamleader_id: currentUser.id
        });

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: "Neuer Tag wurde hinzugefügt"
      });

      setIsAddDateDialogOpen(false);
      setSelectedAgent(null);
      setNewDate(new Date().toISOString().split('T')[0]);
      await fetchData();
    } catch (error) {
      console.error('Error adding date:', error);
      toast({
        title: "Fehler",
        description: "Tag konnte nicht hinzugefügt werden",
        variant: "destructive"
      });
    }
  };

  const openAddDateDialog = (agentId: string, category: string) => {
    setSelectedAgent({ agentId, category });
    setIsAddDateDialogOpen(true);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const getNCRColor = (ncr: number) => {
    if (ncr >= 35) return 'text-green-600';
    if (ncr >= 30) return 'text-yellow-600';
    return 'text-red-600';
  };

  const renderSalesTable = (entries: SalesEntry[], agentId: string, category: string) => {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-lg font-semibold flex items-center gap-2">
            <div className={cn(
              "w-3 h-3 rounded-full",
              category === 'freenet' ? 'bg-green-500' : 'bg-blue-500'
            )} />
            {category === 'freenet' ? 'Freenet' : 'Klarmobil'} Sales Data
          </h4>
          <Badge variant="secondary">{entries.length} Einträge</Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-border">
                <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Datum</th>
                <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Anrufe</th>
                <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Verkäufe</th>
                <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Stornos</th>
                <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Netto</th>
                <th className="text-left py-3 px-4 font-semibold text-muted-foreground">NCR %</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="border-b border-border hover:bg-muted/50 transition-colors">
                  <td className="py-3 px-4">{formatDate(entry.date)}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => updateValue(entry.id, 'calls', entry.calls, -1, agentId)}
                        disabled={savingChanges.has(entry.id)}
                      >
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                      <span className="w-12 text-center font-medium">{entry.calls}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => updateValue(entry.id, 'calls', entry.calls, 1, agentId)}
                        disabled={savingChanges.has(entry.id)}
                      >
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => updateValue(entry.id, 'sales', entry.sales, -1, agentId)}
                        disabled={savingChanges.has(entry.id)}
                      >
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                      <span className="w-12 text-center font-medium text-green-600">{entry.sales}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => updateValue(entry.id, 'sales', entry.sales, 1, agentId)}
                        disabled={savingChanges.has(entry.id)}
                      >
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => updateValue(entry.id, 'cancellations', entry.cancellations, -1, agentId)}
                        disabled={savingChanges.has(entry.id)}
                      >
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                      <span className="w-12 text-center font-medium text-red-600">{entry.cancellations}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => updateValue(entry.id, 'cancellations', entry.cancellations, 1, agentId)}
                        disabled={savingChanges.has(entry.id)}
                      >
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-medium text-green-600">{entry.netto}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className={cn("font-bold", getNCRColor(entry.ncr))}>
                      {entry.ncr.toFixed(1)}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => openAddDateDialog(agentId, category)}
          className="w-full"
        >
          <Plus className="h-4 w-4 mr-2" />
          Neuen Tag hinzufügen
        </Button>
      </div>
    );
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6">
        <AgentPageHeader
          title="Verkaufsdaten eingeben"
          subtitle="Erfasse und verwalte die Sales deiner Agenten"
          icon={TrendingUp}
        >
          <Select
            value={format(selectedMonth, 'yyyy-MM')}
            onValueChange={(value) => {
              const option = availableMonths.find(opt => opt.value === value);
              if (option) setSelectedMonth(option.date);
            }}
            disabled={availableMonths.length === 0}
          >
            <SelectTrigger className="w-[200px] bg-white/20 border-white/30 text-white">
              <SelectValue placeholder="Monat auswählen" />
            </SelectTrigger>
            <SelectContent>
              {availableMonths.length === 0 ? (
                <SelectItem value="no-data" disabled>
                  Keine Daten verfügbar
                </SelectItem>
              ) : (
                availableMonths.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </AgentPageHeader>

        {/* Monthly Statistics */}
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4 sm:p-6">
              <CardTitle className="text-xs sm:text-sm font-medium">Gesamt Calls Klarmobil</CardTitle>
              <Phone className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div className="text-xl sm:text-2xl font-bold">{monthStats.totalKlarmobilCalls.toLocaleString()}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4 sm:p-6">
              <CardTitle className="text-xs sm:text-sm font-medium">Gesamt Calls Freenet</CardTitle>
              <Phone className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div className="text-xl sm:text-2xl font-bold">{monthStats.totalFreenetCalls.toLocaleString()}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4 sm:p-6">
              <CardTitle className="text-xs sm:text-sm font-medium">Netto-Sales Klarmobil</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div className="text-xl sm:text-2xl font-bold text-klarmobil">{monthStats.totalKlarmobilNetto}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 p-4 sm:p-6">
              <CardTitle className="text-xs sm:text-sm font-medium">Netto-Sales Freenet</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div className="text-xl sm:text-2xl font-bold text-green-600">{monthStats.totalFreenetNetto}</div>
            </CardContent>
          </Card>
        </div>

        {/* Agents List */}
        <div className="space-y-4">
          {agentSalesData.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <User className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground">Keine Mitarbeiter gefunden</p>
              </CardContent>
            </Card>
          ) : (
            agentSalesData.map((agentData) => (
              <Card key={agentData.agent.id}>
                <Collapsible
                  open={expandedAgents.has(agentData.agent.id)}
                  onOpenChange={() => toggleAgent(agentData.agent.id)}
                >
                  <CollapsibleTrigger asChild>
                    <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 to-blue-500 flex items-center justify-center">
                            <User className="h-5 w-5 text-white" />
                          </div>
                          <div>
                            <CardTitle className="text-xl">{agentData.agent.name}</CardTitle>
                            <p className="text-sm text-muted-foreground">
                              {agentData.freenet.length + agentData.klarmobil.length} Einträge gesamt
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={cn(
                            "h-5 w-5 transition-transform",
                            expandedAgents.has(agentData.agent.id) && "rotate-180"
                          )}
                        />
                      </div>
                    </CardHeader>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <CardContent className="space-y-8 pt-6">
                      {renderSalesTable(agentData.freenet, agentData.agent.id, 'freenet')}
                      {renderSalesTable(agentData.klarmobil, agentData.agent.id, 'klarmobil')}
                    </CardContent>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
            ))
          )}
        </div>

        {/* Add Date Dialog */}
        <Dialog open={isAddDateDialogOpen} onOpenChange={setIsAddDateDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Neuen Tag hinzufügen</DialogTitle>
              <DialogDescription>
                Wählen Sie ein Datum für den neuen Eintrag
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="date">Datum</Label>
                <Input
                  id="date"
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsAddDateDialogOpen(false)}>
                Abbrechen
              </Button>
              <Button onClick={handleAddNewDate}>
                Hinzufügen
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
