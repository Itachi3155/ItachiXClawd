import { useState, useEffect, useRef } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Download, Users, Plus, Minus, Upload, CheckCircle, AlertCircle, FileText, Save, Building2, Trophy, Medal, Wallet } from "lucide-react";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { format, startOfMonth, addMonths, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { calculateFullSalary, getTaxClassShortLabel, getTaxClassLabel, formatCurrency } from "@/lib/utils/salaryCalculation";
import { useTeamSalaryPdfExport } from "@/hooks/useTeamSalaryPdfExport";
import { TeamSalaryPdfTemplate } from "@/components/salary/TeamSalaryPdfTemplate";
import { SalaryPdfTemplate } from "@/components/salary/SalaryPdfTemplate";

interface AgentData {
  id: string;
  name: string;
  tax_class: number | null;
}

interface ParsedSalaryRow {
  agentName: string;
  taxClass: string;
  baseSalary: number;
  bonuses: number[];
  matchedAgentId: string | null;
  matchedAgentName?: string;
  nameMatches?: boolean;
  error?: string;
  rankingPosition?: number | null;
  rankingBonus?: number;
}

interface SalaryEntry {
  id: string;
  agent_id: string;
  month: string;
  base_salary: number;
  bonuses: number[];
  total_salary: number;
  agent_name?: string;
  tax_class?: number | null;
  ranking_position?: number | null;
  // Berechnete Netto-Werte
  gross_salary?: number;
  pension_contribution?: number;
  tax_base?: number;
  income_tax?: number;
  net_salary?: number;
}

interface RankingAssignments {
  first: string | null;
  second: string | null;
  third: string | null;
}

interface ProjectData {
  id: string;
  name: string;
}

export default function SalaryOverview() {
  const { user } = useAuth();
  const [agents, setAgents] = useState<AgentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [bonusCount, setBonusCount] = useState(2);
  const [savedBonusCount, setSavedBonusCount] = useState<number | null>(null);
  const [bonusNames, setBonusNames] = useState<string[]>([]);
  const [savedBonusNames, setSavedBonusNames] = useState<string[]>([]);
  const [uploadedData, setUploadedData] = useState<ParsedSalaryRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [savedEntries, setSavedEntries] = useState<SalaryEntry[]>([]);
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Refs zur Vermeidung von Endlosschleifen bei Tab-Wechsel
  const hasFetchedProjectsRef = useRef(false);
  const previousProjectIdRef = useRef<string | null>(null);
  const previousAgentsLengthRef = useRef(0);
  const previousMonthRef = useRef<string>(selectedMonth);
  
  // PDF Export
  const { teamTemplateRef, individualTemplateRef, exportTeamToPdf, exportIndividualToPdf, exportAllAsZip } = useTeamSalaryPdfExport();
  const [selectedEntryForPdf, setSelectedEntryForPdf] = useState<SalaryEntry | null>(null);
  
  // Ranking Bonus State
  const [rankingEnabled, setRankingEnabled] = useState(false);
  const [savedRankingEnabled, setSavedRankingEnabled] = useState(false);
  const [rankingAmounts, setRankingAmounts] = useState<number[]>([150, 100, 50]);
  const [savedRankingAmounts, setSavedRankingAmounts] = useState<number[]>([150, 100, 50]);
  const [rankingAssignments, setRankingAssignments] = useState<RankingAssignments>({
    first: null,
    second: null,
    third: null,
  });


  // Lade Projekte des Teamleiters beim Mount - nur einmal
  useEffect(() => {
    if (user?.id && !hasFetchedProjectsRef.current) {
      hasFetchedProjectsRef.current = true;
      fetchTeamleaderProjects();
    }
  }, [user?.id]);

  // Lade Konfiguration und Agenten wenn Projekt sich wirklich aendert
  useEffect(() => {
    if (selectedProjectId && selectedProjectId !== previousProjectIdRef.current) {
      previousProjectIdRef.current = selectedProjectId;
      fetchSalaryConfig();
      fetchAgents();
    }
  }, [selectedProjectId]);

  // Lade gespeicherte Eintraege wenn sich Monat oder Agenten-Anzahl aendert
  useEffect(() => {
    if (agents.length > 0 && selectedProjectId) {
      const monthChanged = selectedMonth !== previousMonthRef.current;
      const agentsChanged = agents.length !== previousAgentsLengthRef.current;
      
      if (monthChanged || agentsChanged) {
        previousMonthRef.current = selectedMonth;
        previousAgentsLengthRef.current = agents.length;
        fetchSavedEntries();
      }
    }
  }, [selectedMonth, agents.length, selectedProjectId]);

  // Lade verfuegbare Monate (mit Eintraegen) wenn Projekt sich aendert
  useEffect(() => {
    if (selectedProjectId) {
      fetchAvailableMonths();
    }
  }, [selectedProjectId]);

  const fetchAvailableMonths = async () => {
    if (!selectedProjectId) return;
    
    try {
      // Hole alle Agenten des Projekts
      const { data: projectAgents } = await supabase
        .from('project_agents')
        .select('agent_id')
        .eq('project_id', selectedProjectId);
      
      if (!projectAgents || projectAgents.length === 0) {
        setAvailableMonths([]);
        return;
      }

      const agentIds = projectAgents.map(pa => pa.agent_id);

      // Hole alle eindeutigen Monate mit Eintraegen
      const { data: entries } = await supabase
        .from('salary_entries')
        .select('month')
        .in('agent_id', agentIds);

      const uniqueMonths = new Set<string>();
      
      if (entries) {
        entries.forEach(e => {
          // Konvertiere yyyy-MM-dd zu yyyy-MM Format
          const monthStr = e.month.substring(0, 7);
          uniqueMonths.add(monthStr);
        });
      }

      // Fuege aktuellen Monat und naechsten Monat hinzu
      const currentMonth = format(new Date(), 'yyyy-MM');
      const nextMonth = format(addMonths(new Date(), 1), 'yyyy-MM');
      
      uniqueMonths.add(currentMonth);
      uniqueMonths.add(nextMonth);

      // Sortiere absteigend (neueste zuerst)
      const sortedMonths = Array.from(uniqueMonths).sort((a, b) => b.localeCompare(a));
      setAvailableMonths(sortedMonths);
    } catch (error) {
      console.error('Error fetching available months:', error);
    }
  };

  const fetchTeamleaderProjects = async () => {
    try {
      setLoading(true);
      
      // Aktuellen User aus der users-Tabelle holen
      const { data: currentUser, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user?.id)
        .single();

      if (userError) throw userError;

      // Projekte des Teamleiters laden
      const { data: teamleaderProjects, error: projectsError } = await supabase
        .from('project_teamleaders')
        .select(`
          project_id,
          projects!inner(id, name)
        `)
        .eq('teamleader_id', currentUser.id);

      if (projectsError) throw projectsError;

      if (teamleaderProjects && teamleaderProjects.length > 0) {
        const projectList = teamleaderProjects.map(tp => ({
          id: (tp.projects as any).id,
          name: (tp.projects as any).name,
        }));
        setProjects(projectList);
        // Erstes Projekt automatisch auswählen
        setSelectedProjectId(projectList[0].id);
      } else {
        setLoading(false);
      }
    } catch (error) {
      console.error('Error fetching projects:', error);
      toast({
        title: "Fehler",
        description: "Projekte konnten nicht geladen werden",
        variant: "destructive",
      });
      setLoading(false);
    }
  };

  const fetchSalaryConfig = async () => {
    if (!selectedProjectId) return;

    try {
      const { data, error } = await supabase
        .from('project_salary_config')
        .select('bonus_columns, bonus_column_names, ranking_bonus_enabled, ranking_bonus_amounts')
        .eq('project_id', selectedProjectId)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setBonusCount(data.bonus_columns);
        setSavedBonusCount(data.bonus_columns);
        const names = (data.bonus_column_names as string[]) || [];
        setBonusNames(names);
        setSavedBonusNames(names);
        
        // Ranking Bonus laden
        setRankingEnabled(data.ranking_bonus_enabled || false);
        setSavedRankingEnabled(data.ranking_bonus_enabled || false);
        const amounts = (data.ranking_bonus_amounts as number[]) || [150, 100, 50];
        setRankingAmounts(amounts);
        setSavedRankingAmounts(amounts);
      } else {
        // Standardwert wenn keine Konfiguration existiert
        setBonusCount(2);
        setSavedBonusCount(null);
        setBonusNames([]);
        setSavedBonusNames([]);
        setRankingEnabled(false);
        setSavedRankingEnabled(false);
        setRankingAmounts([150, 100, 50]);
        setSavedRankingAmounts([150, 100, 50]);
      }
    } catch (error) {
      console.error('Error fetching salary config:', error);
    }
  };

  // Synchronisiere bonusNames mit bonusCount
  useEffect(() => {
    setBonusNames(prev => {
      const newNames = [...prev];
      // Füge leere Namen hinzu wenn bonusCount größer
      while (newNames.length < bonusCount) {
        newNames.push('');
      }
      // Kürze wenn bonusCount kleiner
      return newNames.slice(0, bonusCount);
    });
  }, [bonusCount]);

  const updateBonusName = (index: number, name: string) => {
    setBonusNames(prev => {
      const newNames = [...prev];
      newNames[index] = name;
      return newNames;
    });
  };

  const getBonusColumnName = (index: number) => {
    return bonusNames[index] && bonusNames[index].trim() !== '' 
      ? bonusNames[index] 
      : `Bonus ${index + 1}`;
  };

  const hasConfigChanges = () => {
    if (savedBonusCount !== bonusCount) return true;
    if (JSON.stringify(savedBonusNames) !== JSON.stringify(bonusNames)) return true;
    if (savedRankingEnabled !== rankingEnabled) return true;
    if (JSON.stringify(savedRankingAmounts) !== JSON.stringify(rankingAmounts)) return true;
    return false;
  };

  const updateRankingAmount = (position: number, value: number) => {
    setRankingAmounts(prev => {
      const newAmounts = [...prev];
      newAmounts[position] = value;
      return newAmounts;
    });
  };

  const getRankingBonus = (agentId: string): number => {
    if (!rankingEnabled) return 0;
    if (rankingAssignments.first === agentId) return rankingAmounts[0];
    if (rankingAssignments.second === agentId) return rankingAmounts[1];
    if (rankingAssignments.third === agentId) return rankingAmounts[2];
    return 0;
  };

  const getRankingPosition = (agentId: string): number | null => {
    if (!rankingEnabled) return null;
    if (rankingAssignments.first === agentId) return 1;
    if (rankingAssignments.second === agentId) return 2;
    if (rankingAssignments.third === agentId) return 3;
    return null;
  };

  const getAvailableAgentsForRanking = (currentPosition: 'first' | 'second' | 'third') => {
    const usedIds = new Set<string>();
    if (currentPosition !== 'first' && rankingAssignments.first) usedIds.add(rankingAssignments.first);
    if (currentPosition !== 'second' && rankingAssignments.second) usedIds.add(rankingAssignments.second);
    if (currentPosition !== 'third' && rankingAssignments.third) usedIds.add(rankingAssignments.third);
    
    return uploadedData.filter(row => row.matchedAgentId && !usedIds.has(row.matchedAgentId));
  };

  const fetchAgents = async () => {
    if (!selectedProjectId) return;

    try {
      setLoading(true);
      
      const { data: projectAgents, error: agentsError } = await supabase
        .from('project_agents')
        .select(`
          agent_id,
          users!inner(id, name, tax_class)
        `)
        .eq('project_id', selectedProjectId);

      if (agentsError) throw agentsError;

      const agentList = (projectAgents || []).map(pa => {
        const userData = pa.users as any;
        return {
          id: userData.id,
          name: userData.name,
          tax_class: userData.tax_class,
        };
      });

      setAgents(agentList.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast({
        title: "Fehler",
        description: "Mitarbeiterdaten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchSavedEntries = async () => {
    try {
      const monthDate = startOfMonth(new Date(selectedMonth + '-01'));
      const monthStr = format(monthDate, 'yyyy-MM-dd');

      // Nur Einträge für Agenten des ausgewählten Projekts laden
      const agentIds = agents.map(a => a.id);
      
      if (agentIds.length === 0) {
        setSavedEntries([]);
        return;
      }

      const { data, error } = await supabase
        .from('salary_entries')
        .select('*')
        .eq('month', monthStr)
        .in('agent_id', agentIds);

      if (error) throw error;

      const entriesWithNames = (data || []).map(entry => {
        const agent = agents.find(a => a.id === entry.agent_id);
        const taxClass = agent?.tax_class || 1;
        const bonuses = (entry.bonuses as number[]) || [];
        const rankingBonus = entry.ranking_position && entry.ranking_position >= 1 && entry.ranking_position <= 3
          ? rankingAmounts[entry.ranking_position - 1] || 0
          : 0;
        
        // Berechne Brutto/Netto mit der salaryCalculation Utility
        const calculated = calculateFullSalary(
          { 
            baseSalary: Number(entry.base_salary), 
            bonuses: bonuses, 
            rankingBonus: rankingBonus 
          },
          taxClass
        );

        return {
          ...entry,
          bonuses,
          agent_name: agent?.name || 'Unbekannt',
          tax_class: taxClass,
          gross_salary: calculated.grossSalary,
          pension_contribution: calculated.pensionContribution,
          tax_base: calculated.taxBase,
          income_tax: calculated.incomeTax,
          net_salary: calculated.netSalary,
        };
      });

      setSavedEntries(entriesWithNames);
    } catch (error) {
      console.error('Error fetching saved entries:', error);
    }
  };

  const saveColumnConfig = async () => {
    if (!selectedProjectId || !user) return;

    setSavingConfig(true);
    try {
      // Aktuellen User aus der users-Tabelle holen
      const { data: currentUser, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (userError) throw userError;

      const { error } = await supabase
        .from('project_salary_config')
        .upsert({
          project_id: selectedProjectId,
          bonus_columns: bonusCount,
          bonus_column_names: bonusNames,
          ranking_bonus_enabled: rankingEnabled,
          ranking_bonus_amounts: rankingAmounts,
          created_by: currentUser.id,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'project_id' });

      if (error) throw error;

      setSavedBonusCount(bonusCount);
      setSavedBonusNames([...bonusNames]);
      setSavedRankingEnabled(rankingEnabled);
      setSavedRankingAmounts([...rankingAmounts]);
      toast({
        title: "Konfiguration gespeichert",
        description: `Konfiguration fuer dieses Projekt gespeichert`,
      });
    } catch (error) {
      console.error('Error saving config:', error);
      toast({
        title: "Fehler beim Speichern",
        description: "Die Konfiguration konnte nicht gespeichert werden",
        variant: "destructive",
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const getMonthLabel = () => {
    return format(new Date(selectedMonth + '-01'), 'MMMM_yyyy', { locale: de });
  };

  const getProjectName = () => {
    return projects.find(p => p.id === selectedProjectId)?.name || '';
  };

  const downloadCSV = () => {
    const headers = ['Agentenname', 'Steuerklasse', 'Grundgehalt brutto'];
    for (let i = 0; i < bonusCount; i++) {
      headers.push(getBonusColumnName(i));
    }

    const rows = agents.map(agent => {
      const row = [
        agent.name,
        agent.tax_class ? String(agent.tax_class) : '',
        '',
      ];
      for (let i = 0; i < bonusCount; i++) {
        row.push('');
      }
      return row;
    });

    const csvContent = [
      headers.join(';'),
      ...rows.map(row => row.join(';'))
    ].join('\n');

    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    
    const projectName = getProjectName().replace(/\s+/g, '_');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Gehaltsliste_${projectName}_${getMonthLabel()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast({
      title: "CSV heruntergeladen",
      description: `Gehaltsliste für ${getProjectName()} - ${format(new Date(selectedMonth + '-01'), 'MMMM yyyy', { locale: de })} wurde heruntergeladen`,
    });
  };

  const isHeaderRow = (cells: string[]): boolean => {
    const headerKeywords = ['agentenname', 'name', 'steuerklasse', 'grundgehalt', 'bonus', 'gehalt'];
    const firstCell = cells[0]?.trim().toLowerCase() || '';
    return headerKeywords.some(keyword => firstCell.includes(keyword));
  };

  const parseCSV = (content: string): ParsedSalaryRow[] => {
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length < 1) return [];

    // Check each line and skip header rows automatically
    const dataRows: string[] = [];
    for (const line of lines) {
      const cells = line.includes(';') ? line.split(';') : line.split(',');
      if (!isHeaderRow(cells)) {
        dataRows.push(line);
      }
    }
    
    // Zuordnung über Index - Agenten sind alphabetisch sortiert
    return dataRows.map((line, index) => {
      // Handle both ; and , as delimiters
      const cells = line.includes(';') ? line.split(';') : line.split(',');
      
      const agentName = cells[0]?.trim() || '';
      const taxClass = cells[1]?.trim() || '';
      const baseSalaryStr = cells[2]?.trim().replace(',', '.') || '0';
      const baseSalary = parseFloat(baseSalaryStr) || 0;
      
      // Parse all bonus columns
      const bonuses: number[] = [];
      for (let i = 3; i < cells.length; i++) {
        const bonusStr = cells[i]?.trim().replace(',', '.') || '0';
        const bonus = parseFloat(bonusStr) || 0;
        if (bonus > 0 || cells[i]?.trim()) {
          bonuses.push(bonus);
        }
      }

      // Index-basierte Zuordnung statt Namensvergleich
      const matchedAgent = agents[index] || null;
      const nameMatches = matchedAgent ? 
        matchedAgent.name.toLowerCase() === agentName.toLowerCase() : false;

      return {
        agentName,
        taxClass,
        baseSalary,
        bonuses,
        matchedAgentId: matchedAgent?.id || null,
        matchedAgentName: matchedAgent?.name,
        nameMatches,
        error: matchedAgent ? undefined : 'Kein Agent an dieser Position',
      };
    });
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      const parsed = parseCSV(content);
      setUploadedData(parsed);
      
      const matchedCount = parsed.filter(r => r.matchedAgentId).length;
      const unmatchedCount = parsed.filter(r => !r.matchedAgentId).length;
      
      toast({
        title: "CSV geladen",
        description: `${matchedCount} Agenten zugeordnet, ${unmatchedCount} nicht gefunden`,
      });
    };
    reader.readAsText(file);
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const saveToDatabase = async () => {
    if (!user) {
      toast({
        title: "Fehler",
        description: "Nicht angemeldet",
        variant: "destructive",
      });
      return;
    }

    const validRows = uploadedData.filter(row => row.matchedAgentId && row.baseSalary > 0);
    
    if (validRows.length === 0) {
      toast({
        title: "Keine gültigen Daten",
        description: "Keine Zeilen mit gültigem Agenten und Gehalt gefunden",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);

    try {
      const monthDate = startOfMonth(new Date(selectedMonth + '-01'));
      const monthStr = format(monthDate, 'yyyy-MM-dd');

      // Erst alle bestehenden Einträge für diesen Monat und User löschen
      const { error: deleteError } = await supabase
        .from('salary_entries')
        .delete()
        .eq('month', monthStr)
        .eq('uploaded_by', user.id);

      if (deleteError) throw deleteError;

      // Dann alle neuen Einträge einfügen
      for (const row of validRows) {
        const rankingPos = getRankingPosition(row.matchedAgentId!);
        const rankingBonus = getRankingBonus(row.matchedAgentId!);
        
        // Steuerklasse des Agenten holen
        const agent = agents.find(a => a.id === row.matchedAgentId);
        const agentTaxClass = agent?.tax_class || 1;
        
        // Brutto-Netto-Berechnung durchfuehren
        const salaryCalc = calculateFullSalary(
          {
            baseSalary: row.baseSalary,
            bonuses: row.bonuses,
            rankingBonus: rankingBonus,
          },
          agentTaxClass
        );
        
        const { error } = await supabase
          .from('salary_entries')
          .insert({
            agent_id: row.matchedAgentId!,
            month: monthStr,
            base_salary: row.baseSalary,
            bonuses: row.bonuses,
            total_salary: salaryCalc.grossSalary, // Brutto als total_salary (Rueckwaertskompatibilitaet)
            ranking_position: rankingPos,
            uploaded_by: user.id,
            // Neue Brutto-Netto-Felder
            gross_salary: salaryCalc.grossSalary,
            pension_contribution: salaryCalc.pensionContribution,
            tax_base: salaryCalc.taxBase,
            income_tax: salaryCalc.incomeTax,
            net_salary: salaryCalc.netSalary,
            tax_class: agentTaxClass,
          });

        if (error) throw error;
      }

      toast({
        title: "Erfolgreich gespeichert",
        description: `${validRows.length} Gehälter wurden gespeichert`,
      });

      setUploadedData([]);
      setRankingAssignments({ first: null, second: null, third: null });
      fetchSavedEntries();
    } catch (error) {
      console.error('Error saving salary data:', error);
      toast({
        title: "Fehler beim Speichern",
        description: "Die Gehaltsdaten konnten nicht gespeichert werden",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const getTaxClassLabel = (taxClass: number | null) => {
    return getTaxClassShortLabel(taxClass);
  };

  // Generiere Monatsoptionen basierend auf verfuegbaren Monaten
  const monthOptions = (() => {
    // Fallback: Aktueller und naechster Monat wenn noch keine Daten geladen
    const currentMonth = format(new Date(), 'yyyy-MM');
    const nextMonth = format(addMonths(new Date(), 1), 'yyyy-MM');
    const months = availableMonths.length > 0 
      ? availableMonths 
      : [nextMonth, currentMonth];
    
    return months.map(month => ({
      value: month,
      label: format(parseISO(month + '-01'), 'MMMM yyyy', { locale: de }),
    }));
  })();

  if (loading && projects.length === 0) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  if (projects.length === 0) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-96 gap-4">
          <Building2 className="h-16 w-16 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Kein Projekt zugewiesen</h2>
          <p className="text-muted-foreground">
            Sie sind keinem Projekt als Teamleiter zugewiesen.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <AgentPageHeader
          title="Lohn"
          subtitle="Mitarbeiterliste exportieren und Gehaelter importieren"
          icon={Wallet}
        >
          <div className="flex flex-col sm:flex-row gap-2">
            {/* Projektauswahl */}
            {projects.length > 1 && (
              <Select value={selectedProjectId || ''} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="w-[200px] bg-white/20 border-white/30 text-primary-foreground">
                  <Building2 className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Projekt auswaehlen" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map(project => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {/* Monatsauswahl */}
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="w-[200px] bg-white/20 border-white/30 text-primary-foreground">
                <SelectValue placeholder="Monat auswaehlen" />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map(option => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </AgentPageHeader>

        {/* Projekt-Info Badge */}
        {projects.length === 1 && (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-sm">
              <Building2 className="h-3 w-3 mr-1" />
              {getProjectName()}
            </Badge>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : (
          <>
            {/* Download Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Download className="h-5 w-5" />
                  Mitarbeiterliste herunterladen
                </CardTitle>
                <CardDescription>
                  Erstellen Sie eine CSV-Datei mit allen Agenten aus {getProjectName()}. Die Spalten für Grundgehalt und Bonus sind leer zum manuellen Ausfüllen.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <Label htmlFor="bonusCount" className="whitespace-nowrap">Anzahl Bonus-Spalten:</Label>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setBonusCount(Math.max(1, bonusCount - 1))}
                      disabled={bonusCount <= 1}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <Input
                      id="bonusCount"
                      type="number"
                      min={1}
                      max={10}
                      value={bonusCount}
                      onChange={(e) => setBonusCount(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))}
                      className="w-20 text-center"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setBonusCount(Math.min(10, bonusCount + 1))}
                      disabled={bonusCount >= 10}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="p-4 bg-muted rounded-lg space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Vorschau der CSV-Spalten:</p>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={saveColumnConfig}
                      disabled={!hasConfigChanges() || savingConfig}
                    >
                      <Save className="h-4 w-4 mr-2" />
                      {savingConfig ? 'Speichern...' : (hasConfigChanges() ? 'Konfiguration speichern' : 'Gespeichert')}
                    </Button>
                  </div>
                  
                  {/* Bonus-Spaltennamen bearbeiten */}
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Bonus-Spalten benennen (optional):</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {Array.from({ length: bonusCount }, (_, i) => (
                        <Input
                          key={i}
                          placeholder={`Bonus ${i + 1}`}
                          value={bonusNames[i] || ''}
                          onChange={(e) => updateBonusName(i, e.target.value)}
                          className="h-8 text-sm"
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">Agentenname</Badge>
                    <Badge variant="secondary">Steuerklasse</Badge>
                    <Badge variant="secondary">Grundgehalt brutto</Badge>
                    {Array.from({ length: bonusCount }, (_, i) => (
                      <Badge key={i} variant="outline">{getBonusColumnName(i)}</Badge>
                    ))}
                  </div>
                  
                  {/* Ranking-Bonus Konfiguration */}
                  <div className="border-t pt-4 mt-4">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-amber-500" />
                        <Label htmlFor="ranking-bonus" className="font-medium">Ranking-Bonus aktivieren</Label>
                      </div>
                      <Switch
                        id="ranking-bonus"
                        checked={rankingEnabled}
                        onCheckedChange={setRankingEnabled}
                      />
                    </div>
                    
                    {rankingEnabled && (
                      <div className="space-y-3 pl-6">
                        <p className="text-xs text-muted-foreground">Bonus-Beträge für die Top 3 Agenten:</p>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs flex items-center gap-1">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-white text-xs font-bold">1</span>
                              Platz
                            </Label>
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                min={0}
                                value={rankingAmounts[0]}
                                onChange={(e) => updateRankingAmount(0, parseInt(e.target.value) || 0)}
                                className="h-8 text-sm"
                              />
                              <span className="text-sm text-muted-foreground">EUR</span>
                            </div>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs flex items-center gap-1">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-400 text-white text-xs font-bold">2</span>
                              Platz
                            </Label>
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                min={0}
                                value={rankingAmounts[1]}
                                onChange={(e) => updateRankingAmount(1, parseInt(e.target.value) || 0)}
                                className="h-8 text-sm"
                              />
                              <span className="text-sm text-muted-foreground">EUR</span>
                            </div>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs flex items-center gap-1">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-700 text-white text-xs font-bold">3</span>
                              Platz
                            </Label>
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                min={0}
                                value={rankingAmounts[2]}
                                onChange={(e) => updateRankingAmount(2, parseInt(e.target.value) || 0)}
                                className="h-8 text-sm"
                              />
                              <span className="text-sm text-muted-foreground">EUR</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {hasConfigChanges() && savedBonusCount !== null && (
                    <p className="text-xs text-muted-foreground">
                      Änderungen noch nicht gespeichert
                    </p>
                  )}
                </div>

                <Button onClick={downloadCSV} className="w-full sm:w-auto" size="lg" disabled={agents.length === 0}>
                  <Download className="h-4 w-4 mr-2" />
                  CSV herunterladen - {format(new Date(selectedMonth + '-01'), 'MMMM yyyy', { locale: de })}
                </Button>
              </CardContent>
            </Card>

            {/* Upload Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5" />
                  Gehaltsdaten hochladen
                </CardTitle>
                <CardDescription>
                  Laden Sie die ausgefüllte CSV-Datei hoch, um die Gehälter zu importieren. Die Daten werden für {format(new Date(selectedMonth + '-01'), 'MMMM yyyy', { locale: de })} gespeichert.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <Input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    onChange={handleFileUpload}
                    className="max-w-md"
                  />
                </div>

                {uploadedData.length > 0 && (
                  <>
                    <div className="p-4 bg-muted rounded-lg">
                      <p className="text-sm font-medium mb-2">Vorschau der hochgeladenen Daten:</p>
                      <div className="flex gap-4 text-sm flex-wrap">
                        <span className="flex items-center gap-1">
                          <CheckCircle className="h-4 w-4 text-primary" />
                          {uploadedData.filter(r => r.matchedAgentId).length} zugeordnet
                        </span>
                        <span className="flex items-center gap-1">
                          <AlertCircle className="h-4 w-4 text-destructive" />
                          {uploadedData.filter(r => !r.matchedAgentId).length} nicht gefunden
                        </span>
                        {uploadedData.length !== agents.length && (
                          <span className="flex items-center gap-1 text-amber-600">
                            <AlertCircle className="h-4 w-4" />
                            Zeilenanzahl ({uploadedData.length}) stimmt nicht mit Agenten ({agents.length}) überein
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Ranking-Bonus Vergabe */}
                    {rankingEnabled && (
                      <div className="p-4 border rounded-lg bg-gradient-to-r from-amber-50 to-amber-100 dark:from-amber-950/30 dark:to-amber-900/20">
                        <div className="flex items-center gap-2 mb-4">
                          <Trophy className="h-5 w-5 text-amber-500" />
                          <h4 className="font-semibold">Ranking-Bonus vergeben</h4>
                        </div>
                        <p className="text-sm text-muted-foreground mb-4">
                          Wählen Sie die Top 3 Agenten aus, die einen Ranking-Bonus erhalten sollen:
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {/* Platz 1 */}
                          <div className="space-y-2">
                            <Label className="flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-500 text-white text-sm font-bold">1</span>
                              Platz ({rankingAmounts[0]} EUR)
                            </Label>
                            <Select
                              value={rankingAssignments.first || 'none'}
                              onValueChange={(v) => setRankingAssignments(prev => ({ ...prev, first: v === 'none' ? null : v }))}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Agent auswählen" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">-- Nicht vergeben --</SelectItem>
                                {getAvailableAgentsForRanking('first').map(row => (
                                  <SelectItem key={row.matchedAgentId} value={row.matchedAgentId!}>
                                    {row.matchedAgentName || row.agentName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          
                          {/* Platz 2 */}
                          <div className="space-y-2">
                            <Label className="flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-400 text-white text-sm font-bold">2</span>
                              Platz ({rankingAmounts[1]} EUR)
                            </Label>
                            <Select
                              value={rankingAssignments.second || 'none'}
                              onValueChange={(v) => setRankingAssignments(prev => ({ ...prev, second: v === 'none' ? null : v }))}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Agent auswählen" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">-- Nicht vergeben --</SelectItem>
                                {getAvailableAgentsForRanking('second').map(row => (
                                  <SelectItem key={row.matchedAgentId} value={row.matchedAgentId!}>
                                    {row.matchedAgentName || row.agentName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          
                          {/* Platz 3 */}
                          <div className="space-y-2">
                            <Label className="flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700 text-white text-sm font-bold">3</span>
                              Platz ({rankingAmounts[2]} EUR)
                            </Label>
                            <Select
                              value={rankingAssignments.third || 'none'}
                              onValueChange={(v) => setRankingAssignments(prev => ({ ...prev, third: v === 'none' ? null : v }))}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Agent auswählen" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">-- Nicht vergeben --</SelectItem>
                                {getAvailableAgentsForRanking('third').map(row => (
                                  <SelectItem key={row.matchedAgentId} value={row.matchedAgentId!}>
                                    {row.matchedAgentName || row.agentName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="overflow-x-auto max-h-80">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Status</TableHead>
                            <TableHead>CSV-Name</TableHead>
                            <TableHead>Zugeordnet zu</TableHead>
                            <TableHead>Steuerklasse</TableHead>
                            <TableHead className="text-right">Grundgehalt</TableHead>
                            <TableHead className="text-right">Bonus</TableHead>
                            {rankingEnabled && <TableHead className="text-right">Ranking-Bonus</TableHead>}
                            <TableHead className="text-right">Gesamt</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {uploadedData.map((row, idx) => {
                            const rankingBonus = row.matchedAgentId ? getRankingBonus(row.matchedAgentId) : 0;
                            const rankingPos = row.matchedAgentId ? getRankingPosition(row.matchedAgentId) : null;
                            const totalWithRanking = row.baseSalary + row.bonuses.reduce((sum, b) => sum + b, 0) + rankingBonus;
                            
                            return (
                              <TableRow key={idx} className={row.matchedAgentId ? (row.nameMatches ? '' : 'bg-amber-50 dark:bg-amber-950/20') : 'bg-destructive/10'}>
                                <TableCell>
                                  {row.matchedAgentId ? (
                                    row.nameMatches ? (
                                      <CheckCircle className="h-4 w-4 text-primary" />
                                    ) : (
                                      <AlertCircle className="h-4 w-4 text-amber-500" />
                                    )
                                  ) : (
                                    <AlertCircle className="h-4 w-4 text-destructive" />
                                  )}
                                </TableCell>
                                <TableCell className="font-medium">{row.agentName}</TableCell>
                                <TableCell>
                                  {row.matchedAgentName ? (
                                    <span className={row.nameMatches ? 'text-primary' : 'text-amber-600 font-medium'}>
                                      {row.matchedAgentName}
                                    </span>
                                  ) : (
                                    <span className="text-destructive">-</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {row.taxClass ? (
                                    <Badge variant="outline">
                                      {row.taxClass === '1' ? 'Kosovo' : row.taxClass === '2' ? 'Ausland' : row.taxClass}
                                    </Badge>
                                  ) : '-'}
                                </TableCell>
                                <TableCell className="text-right">{row.baseSalary.toFixed(2)} EUR</TableCell>
                                <TableCell className="text-right">
                                  {row.bonuses.length > 0 
                                    ? row.bonuses.reduce((sum, b) => sum + b, 0).toFixed(2) + ' EUR'
                                    : '-'
                                  }
                                </TableCell>
                                {rankingEnabled && (
                                  <TableCell className="text-right">
                                    {rankingPos ? (
                                      <Badge className={
                                        rankingPos === 1 ? 'bg-amber-500 hover:bg-amber-600' :
                                        rankingPos === 2 ? 'bg-slate-400 hover:bg-slate-500' :
                                        'bg-amber-700 hover:bg-amber-800'
                                      }>
                                        {rankingPos}. Platz
                                      </Badge>
                                    ) : '-'}
                                  </TableCell>
                                )}
                                <TableCell className="text-right font-semibold">
                                  {totalWithRanking.toFixed(2)} EUR
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>

                    <div className="flex gap-4">
                      <Button 
                        onClick={saveToDatabase} 
                        disabled={uploading || uploadedData.filter(r => r.matchedAgentId && r.baseSalary > 0).length === 0}
                        size="lg"
                      >
                        {uploading ? (
                          <>
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                            Speichern...
                          </>
                        ) : (
                          <>
                            <CheckCircle className="h-4 w-4 mr-2" />
                            {uploadedData.filter(r => r.matchedAgentId && r.baseSalary > 0).length} Gehälter speichern
                          </>
                        )}
                      </Button>
                      <Button variant="outline" onClick={() => {
                        setUploadedData([]);
                        setRankingAssignments({ first: null, second: null, third: null });
                      }}>
                        Abbrechen
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Saved Entries Table */}
            {savedEntries.length > 0 && (
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <FileText className="h-5 w-5" />
                        Gespeicherte Gehälter - {format(new Date(selectedMonth + '-01'), 'MMMM yyyy', { locale: de })}
                      </CardTitle>
                      <CardDescription>
                        {savedEntries.length} Gehaltseinträge für diesen Monat
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.preventDefault();
                          exportTeamToPdf({
                            month: selectedMonth,
                            projectName: getProjectName(),
                          });
                        }}
                        className="gap-2"
                      >
                        <Download className="h-4 w-4" />
                        Team PDF gesamt
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.preventDefault();
                          exportAllAsZip(
                            {
                              month: selectedMonth,
                              projectName: getProjectName(),
                              entries: savedEntries.map(entry => ({
                                agentName: entry.agent_name || 'Unbekannt',
                                prepareTemplate: async () => {},
                              })),
                            },
                            setSelectedEntryForPdf,
                            (index) => savedEntries[index]
                          );
                        }}
                        className="gap-2"
                      >
                        <Download className="h-4 w-4" />
                        Team PDF einzeln (ZIP)
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10"></TableHead>
                          <TableHead>Agentenname</TableHead>
                          <TableHead>Steuerklasse</TableHead>
                          <TableHead className="text-right">Grundgehalt</TableHead>
                          {Array.from({ length: bonusCount }, (_, i) => (
                            <TableHead key={i} className="text-right">{getBonusColumnName(i)}</TableHead>
                          ))}
                          {rankingEnabled && <TableHead className="text-center">Ranking</TableHead>}
                          <TableHead className="text-right">Brutto</TableHead>
                          <TableHead className="text-right">Rente</TableHead>
                          <TableHead className="text-right">Steuer</TableHead>
                          <TableHead className="text-right font-semibold">Netto</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {savedEntries.map((entry) => (
                            <TableRow key={entry.id}>
                              <TableCell className="w-10">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    setSelectedEntryForPdf(entry);
                                    setTimeout(() => {
                                      exportIndividualToPdf({
                                        month: selectedMonth,
                                        agentName: entry.agent_name || 'Agent',
                                      });
                                    }, 100);
                                  }}
                                  title="PDF herunterladen"
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                              </TableCell>
                              <TableCell className="font-medium">{entry.agent_name}</TableCell>
                              <TableCell>
                                {entry.tax_class ? (
                                  <Badge variant="outline">
                                    {entry.tax_class} ({getTaxClassLabel(entry.tax_class)})
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">{formatCurrency(Number(entry.base_salary))}</TableCell>
                              {Array.from({ length: bonusCount }, (_, i) => (
                                <TableCell key={i} className="text-right">
                                  {entry.bonuses[i] !== undefined && entry.bonuses[i] !== 0
                                    ? formatCurrency(Number(entry.bonuses[i]))
                                    : '-'
                                  }
                                </TableCell>
                              ))}
                              {rankingEnabled && (
                                <TableCell className="text-center">
                                  {entry.ranking_position ? (
                                    <Badge className={
                                      entry.ranking_position === 1 ? 'bg-amber-500 hover:bg-amber-600' :
                                      entry.ranking_position === 2 ? 'bg-slate-400 hover:bg-slate-500' :
                                      'bg-amber-700 hover:bg-amber-800'
                                    }>
                                      <Trophy className="h-3 w-3 mr-1" />
                                      {entry.ranking_position}. Platz
                                    </Badge>
                                  ) : '-'}
                                </TableCell>
                              )}
                              <TableCell className="text-right font-medium">
                                {formatCurrency(entry.gross_salary || 0)}
                              </TableCell>
                              <TableCell className="text-right text-muted-foreground">
                                -{formatCurrency(entry.pension_contribution || 0)}
                              </TableCell>
                              <TableCell className="text-right text-muted-foreground">
                                -{formatCurrency(entry.income_tax || 0)}
                              </TableCell>
                              <TableCell className="text-right font-bold text-primary">
                                {formatCurrency(entry.net_salary || 0)}
                              </TableCell>
                            </TableRow>
                        ))}
                        {/* Summenzeile */}
                        <TableRow className="bg-muted/50 border-t-2 border-border font-semibold">
                          <TableCell colSpan={3 + bonusCount + (rankingEnabled ? 1 : 0) + 1} className="text-right font-bold">
                            Summe
                          </TableCell>
                          <TableCell className="text-right font-bold">
                            {formatCurrency(savedEntries.reduce((sum, e) => sum + (e.gross_salary || 0), 0))}
                          </TableCell>
                          <TableCell className="text-right font-bold text-muted-foreground">
                            -{formatCurrency(savedEntries.reduce((sum, e) => sum + (e.pension_contribution || 0), 0))}
                          </TableCell>
                          <TableCell className="text-right font-bold text-muted-foreground">
                            -{formatCurrency(savedEntries.reduce((sum, e) => sum + (e.income_tax || 0), 0))}
                          </TableCell>
                          <TableCell className="text-right font-bold text-primary">
                            {formatCurrency(savedEntries.reduce((sum, e) => sum + (e.net_salary || 0), 0))}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Agent Preview Table */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Mitarbeiterübersicht ({agents.length})
                </CardTitle>
                <CardDescription>
                  Vorschau der Agenten aus {getProjectName()}, die in der CSV-Datei enthalten sein werden
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Agentenname</TableHead>
                        <TableHead>Steuerklasse</TableHead>
                        <TableHead className="text-muted-foreground">Grundgehalt brutto</TableHead>
                        {Array.from({ length: bonusCount }, (_, i) => (
                          <TableHead key={i} className="text-muted-foreground">Bonus {i + 1}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {agents.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3 + bonusCount} className="text-center py-8 text-muted-foreground">
                            Keine Mitarbeiter in diesem Projekt gefunden
                          </TableCell>
                        </TableRow>
                      ) : (
                        agents.map((agent) => (
                          <TableRow key={agent.id}>
                            <TableCell className="font-medium">{agent.name}</TableCell>
                            <TableCell>
                              {agent.tax_class ? (
                                <Badge variant="outline">
                                  {agent.tax_class} ({getTaxClassLabel(agent.tax_class)})
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="text-muted-foreground italic">leer</TableCell>
                            {Array.from({ length: bonusCount }, (_, i) => (
                              <TableCell key={i} className="text-muted-foreground italic">leer</TableCell>
                            ))}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Hidden PDF Templates */}
      <div style={{ position: 'absolute', left: '-9999px', top: 0 }}>
        <TeamSalaryPdfTemplate
          ref={teamTemplateRef}
          projectName={getProjectName()}
          month={selectedMonth}
          entries={savedEntries.map(entry => ({
            agent_name: entry.agent_name || 'Unbekannt',
            tax_class: entry.tax_class || null,
            base_salary: Number(entry.base_salary),
            bonuses: entry.bonuses || [],
            ranking_position: entry.ranking_position || null,
            gross_salary: entry.gross_salary || 0,
            pension_contribution: entry.pension_contribution || 0,
            income_tax: entry.income_tax || 0,
            net_salary: entry.net_salary || 0,
          }))}
          bonusNames={bonusNames}
          rankingEnabled={rankingEnabled}
        />
        
        {selectedEntryForPdf && (
          <SalaryPdfTemplate
            ref={individualTemplateRef}
            agentName={selectedEntryForPdf.agent_name || 'Unbekannt'}
            month={selectedMonth}
            taxClass={selectedEntryForPdf.tax_class || null}
            baseSalary={Number(selectedEntryForPdf.base_salary)}
            bonuses={(selectedEntryForPdf.bonuses || []).map((amount, i) => ({
              name: getBonusColumnName(i),
              amount: Number(amount),
            })).filter(b => b.amount > 0)}
            rankingPosition={selectedEntryForPdf.ranking_position || null}
            rankingBonus={
              selectedEntryForPdf.ranking_position && selectedEntryForPdf.ranking_position >= 1 && selectedEntryForPdf.ranking_position <= 3
                ? rankingAmounts[selectedEntryForPdf.ranking_position - 1] || 0
                : 0
            }
            grossSalary={selectedEntryForPdf.gross_salary || 0}
            pensionContribution={selectedEntryForPdf.pension_contribution || 0}
            taxBase={selectedEntryForPdf.tax_base || 0}
            incomeTax={selectedEntryForPdf.income_tax || 0}
            netSalary={selectedEntryForPdf.net_salary || 0}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
