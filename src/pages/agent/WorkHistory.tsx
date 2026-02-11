import { useState, useEffect, useMemo } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { AgentPageHeader } from '@/components/layout/AgentPageHeader';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarChart3, Clock } from 'lucide-react';
import { useAgentWorkData } from '@/hooks/useAgentWorkData';
import { AgentWorkStatsDisplay } from '@/components/agent-work/AgentWorkStats';
import { AgentWorkDataTable } from '@/components/agent-work/AgentWorkDataTable';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { toast } from 'sonner';

export default function WorkHistory() {
  const { user } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [availableMonths, setAvailableMonths] = useState<{ value: string; label: string }[]>([]);

  // Hole users.id aus public.users Tabelle
  useEffect(() => {
    if (user?.id) {
      fetchUserId();
    }
  }, [user?.id]);

  // Lade Projekt-ID wenn userId verfügbar
  useEffect(() => {
    if (userId) {
      fetchAgentProject();
    }
  }, [userId]);


  const fetchUserId = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user!.id)
        .single();

      if (error) throw error;
      if (data) {
        setUserId(data.id);
      }
    } catch (error) {
      console.error('Error fetching user ID:', error);
      toast.error('Fehler beim Laden der Benutzerdaten');
    }
  };

  const fetchAgentProject = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', userId!)
        .single();

      if (error) throw error;
      setProjectId(data.project_id);
      
      // Lade verfügbare Monate
      await fetchAvailableMonths(data.project_id);
    } catch (error) {
      console.error('Error fetching agent project:', error);
      toast.error('Fehler beim Laden des Projekts');
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableMonths = async (projectIdParam: string) => {
    try {
      const { data, error } = await supabase
        .from('work_sessions')
        .select('date')
        .eq('agent_id', userId!)
        .eq('project_id', projectIdParam)
        .order('date', { ascending: false });

      if (error) throw error;

      // Extrahiere eindeutige Monate
      const monthsSet = new Set<string>();
      data?.forEach((session) => {
        const date = new Date(session.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        monthsSet.add(monthKey);
      });

      // Konvertiere zu Array und sortiere absteigend
      const months = Array.from(monthsSet)
        .sort((a, b) => b.localeCompare(a))
        .map((monthKey) => {
          const [year, month] = monthKey.split('-').map(Number);
          const date = new Date(year, month - 1, 1);
          return {
            value: monthKey,
            label: date.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
          };
        });

      // Füge "Gesamt" Option hinzu (letzte 12 Monate)
      if (months.length > 0) {
        setAvailableMonths([
          { value: 'all', label: 'Gesamt (letzte 12 Monate)' },
          ...months
        ]);
        
        // Setze aktuellen Monat als Default (falls vorhanden)
        const now = new Date();
        const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const hasCurrentMonth = months.some(m => m.value === currentMonth);
        
        if (hasCurrentMonth) {
          setSelectedMonth(currentMonth);
        } else {
          // Sonst neuesten Monat wählen
          setSelectedMonth(months[0].value);
        }
      }
    } catch (error) {
      console.error('Error fetching available months:', error);
    }
  };

  // Berechne Datumsbereich aus Monat
  const dateRange = useMemo(() => {
    const now = new Date();
    
    if (!selectedMonth) {
      // Default: aktueller Monat
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0)
      };
    }
    
    if (selectedMonth === 'all') {
      // Letzte 12 Monate
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0); // Ende aktueller Monat
      const start = new Date(now.getFullYear() - 1, now.getMonth() + 1, 1); // Vor 12 Monaten
      return { start, end };
    }
    
    // Spezifischer Monat
    const [year, month] = selectedMonth.split('-').map(Number);
    return {
      start: new Date(year, month - 1, 1),
      end: new Date(year, month, 0)
    };
  }, [selectedMonth]);

  // Lade Arbeitsdaten
  const { workSessions, stats, monthlyContractData, loading: dataLoading } = useAgentWorkData(
    userId,
    projectId,
    dateRange
  );

  if (loading) {
    return (
      <DashboardLayout>
        <LoadingSpinner text="Lade Daten..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          icon={Clock}
          title="Deine Arbeitszeit-Übersicht"
          subtitle="Detaillierte Auswertung deiner geleisteten Arbeitsstunden"
        />

        {/* Monatsauswahl */}
        <div className="max-w-md">
          <label className="text-sm font-medium mb-2 block">Zeitraum auswählen</label>
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger>
              <SelectValue placeholder="Zeitraum auswählen" />
            </SelectTrigger>
            <SelectContent>
              {availableMonths.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Arbeitsdaten */}
        {selectedMonth && projectId && availableMonths.length > 0 ? (
          <>
            {dataLoading ? (
              <LoadingSpinner text="Lade Arbeitsdaten..." />
            ) : (
              <>
                {/* Statistiken */}
                <AgentWorkStatsDisplay 
                  stats={stats} 
                  monthlyContractData={monthlyContractData}
                />

                {/* Arbeitstage-Tabelle */}
                <AgentWorkDataTable
                  sessions={workSessions}
                  showStatus={true}
                />
              </>
            )}
          </>
        ) : (
          <div className="text-center text-muted-foreground py-12">
            {availableMonths.length === 0 ? 'Keine Arbeitsdaten vorhanden' : 'Bitte wählen Sie einen Zeitraum aus'}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
