import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Wallet, Trophy, Euro, Calculator, PiggyBank, Receipt, Banknote, Minus, TrendingUp, ChevronRight, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { format, startOfMonth, subMonths, addMonths, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { getTaxClassLabel, formatCurrency, calculateFullSalary } from "@/lib/utils/salaryCalculation";
import { SalaryPdfTemplate } from "@/components/salary/SalaryPdfTemplate";
import { useSalaryPdfExport } from "@/hooks/useSalaryPdfExport";

interface SalaryEntry {
  id: string;
  month: string;
  base_salary: number;
  bonuses: number[];
  total_salary: number;
  ranking_position: number | null;
  gross_salary: number;
  pension_contribution: number;
  tax_base: number;
  income_tax: number;
  net_salary: number;
  tax_class: number | null;
}

interface ProjectSalaryConfig {
  bonus_columns: number;
  bonus_column_names: string[];
  ranking_bonus_enabled: boolean;
  ranking_bonus_amounts: number[];
}

export default function MySalary() {
  const { user } = useAuth();
  const { templateRef, exportToPdf } = useSalaryPdfExport();
  const [loading, setLoading] = useState(true);
  const [salaryEntries, setSalaryEntries] = useState<SalaryEntry[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>(format(startOfMonth(new Date()), 'yyyy-MM'));
  const [agentId, setAgentId] = useState<string | null>(null);
  const [projectConfig, setProjectConfig] = useState<ProjectSalaryConfig | null>(null);
  const [agentTaxClass, setAgentTaxClass] = useState<number | null>(null);
  const [agentName, setAgentName] = useState<string>("");

  // Monate nur aus vorhandenen Gehaltsdaten generieren
  const monthOptions = salaryEntries.map(entry => {
    // entry.month ist bereits im Format 'YYYY-MM-DD', wir brauchen nur 'YYYY-MM'
    const monthValue = entry.month.substring(0, 7);
    const date = parseISO(entry.month);
    return { 
      value: monthValue, 
      label: format(date, 'MMMM yyyy', { locale: de }) 
    };
  }).sort((a, b) => b.value.localeCompare(a.value)); // Neueste zuerst

  useEffect(() => {
    if (user) {
      fetchAgentId();
    }
  }, [user]);

  useEffect(() => {
    if (agentId) {
      fetchSalaryEntries();
      fetchProjectConfig();
    }
  }, [agentId]);

  const fetchAgentId = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, tax_class, name')
        .eq('auth_user_id', user?.id)
        .single();

      if (error) throw error;
      setAgentId(data.id);
      setAgentTaxClass(data.tax_class);
      setAgentName(data.name || "");
    } catch (error) {
      console.error('Error fetching agent id:', error);
      setLoading(false);
    }
  };

  const fetchProjectConfig = async () => {
    if (!agentId) return;

    try {
      const { data: projectAgent, error: paError } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', agentId)
        .limit(1)
        .single();

      if (paError) throw paError;

      const { data: config, error: configError } = await supabase
        .from('project_salary_config')
        .select('bonus_columns, bonus_column_names, ranking_bonus_enabled, ranking_bonus_amounts')
        .eq('project_id', projectAgent.project_id)
        .maybeSingle();

      if (configError) throw configError;

      if (config) {
        setProjectConfig({
          bonus_columns: config.bonus_columns,
          bonus_column_names: (config.bonus_column_names as string[]) || [],
          ranking_bonus_enabled: config.ranking_bonus_enabled || false,
          ranking_bonus_amounts: (config.ranking_bonus_amounts as number[]) || [150, 100, 50],
        });
      }
    } catch (error) {
      console.error('Error fetching project config:', error);
    }
  };

  const fetchSalaryEntries = async () => {
    if (!agentId) return;

    setLoading(true);
    try {
      const startDate = format(subMonths(new Date(), 11), 'yyyy-MM-01');
      const endDate = format(addMonths(new Date(), 1), 'yyyy-MM-01');

      const { data, error } = await supabase
        .from('salary_entries')
        .select('*')
        .eq('agent_id', agentId)
        .gte('month', startDate)
        .lte('month', endDate)
        .order('month', { ascending: false });

      if (error) throw error;

      setSalaryEntries((data || []).map(entry => {
        const bonuses = (entry.bonuses as number[]) || [];
        const grossFromDb = Number(entry.gross_salary);
        const netFromDb = Number(entry.net_salary);
        const taxClass = entry.tax_class || agentTaxClass || 1;
        
        if (grossFromDb > 0 && netFromDb > 0 && netFromDb < grossFromDb) {
          return {
            ...entry,
            bonuses,
            gross_salary: grossFromDb,
            pension_contribution: Number(entry.pension_contribution) || 0,
            tax_base: Number(entry.tax_base) || 0,
            income_tax: Number(entry.income_tax) || 0,
            net_salary: netFromDb,
            tax_class: taxClass,
          };
        }
        
        const grossSalary = Number(entry.total_salary) || Number(entry.base_salary);
        const calculated = calculateFullSalary(
          { baseSalary: grossSalary, bonuses: [], rankingBonus: 0 },
          taxClass
        );
        
        return {
          ...entry,
          bonuses,
          gross_salary: calculated.grossSalary,
          pension_contribution: calculated.pensionContribution,
          tax_base: calculated.taxBase,
          income_tax: calculated.incomeTax,
          net_salary: calculated.netSalary,
          tax_class: calculated.taxClass,
        };
      }));
      
      // Automatisch den neuesten Monat mit Daten auswaehlen
      if (data && data.length > 0) {
        const latestMonth = data[0].month.substring(0, 7);
        setSelectedMonth(latestMonth);
      }
    } catch (error) {
      console.error('Error fetching salary entries:', error);
    } finally {
      setLoading(false);
    }
  };

  const getBonusColumnName = (index: number) => {
    if (projectConfig?.bonus_column_names?.[index]) {
      return projectConfig.bonus_column_names[index];
    }
    return `Bonus ${index + 1}`;
  };

  const getRankingBadge = (position: number | null) => {
    if (!position) return null;
    
    const badgeClass = 
      position === 1 ? 'bg-amber-500 hover:bg-amber-600' :
      position === 2 ? 'bg-slate-400 hover:bg-slate-500' :
      'bg-amber-700 hover:bg-amber-800';

    return (
      <Badge className={badgeClass}>
        <Trophy className="h-3 w-3 mr-1" />
        {position}. Platz
      </Badge>
    );
  };

  const getRankingBonus = (position: number | null) => {
    if (!position || !projectConfig?.ranking_bonus_enabled) return 0;
    if (position >= 1 && position <= 3) {
      return projectConfig.ranking_bonus_amounts[position - 1] || 0;
    }
    return 0;
  };

  const selectedEntry = salaryEntries.find(
    entry => entry.month.startsWith(selectedMonth)
  );

  const yearTotal = salaryEntries.reduce((sum, entry) => sum + Number(entry.net_salary), 0);

  // Prepare bonuses for PDF template
  const getBonusesForPdf = () => {
    if (!selectedEntry) return [];
    return selectedEntry.bonuses.map((amount, i) => ({
      name: getBonusColumnName(i),
      amount: Number(amount) || 0,
    }));
  };

  const handleExportPdf = () => {
    if (!selectedEntry) return;
    exportToPdf({
      month: selectedMonth,
      agentName: agentName,
    });
  };

  if (loading && !agentId) {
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
      <div className="space-y-6">
        {/* Header */}
        <AgentPageHeader
          title="Mein Gehalt"
          subtitle="Detaillierte Gehaltsabrechnung mit allen Abzügen"
          icon={Wallet}
        >
          {agentTaxClass && (
            <Badge variant="outline" className="bg-white/20 border-white/30 text-primary-foreground">
              {getTaxClassLabel(agentTaxClass)}
            </Badge>
          )}
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-[180px] bg-white/20 border-white/30 text-primary-foreground">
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
          {selectedEntry && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportPdf}
              className="bg-white/20 border-white/30 text-primary-foreground hover:bg-white/30"
            >
              <Download className="h-4 w-4 mr-2" />
              PDF
            </Button>
          )}
        </AgentPageHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : !selectedEntry ? (
          <Card>
            <CardContent className="py-16">
              <div className="text-center text-muted-foreground">
                <Wallet className="h-16 w-16 mx-auto mb-4 opacity-20" />
                <p className="text-lg font-medium">Keine Gehaltsdaten vorhanden</p>
                <p className="text-sm">Für {monthOptions.find(m => m.value === selectedMonth)?.label} wurden noch keine Daten erfasst.</p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Hauptkarte: Detaillierte Aufschlüsselung */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calculator className="h-5 w-5" />
                  Gehaltsabrechnung {format(parseISO(selectedEntry.month), 'MMMM yyyy', { locale: de })}
                </CardTitle>
                <CardDescription>
                  Vollständige Aufschlüsselung aller Bestandteile und Abzüge
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Brutto-Zusammensetzung */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-2">
                    <Euro className="h-4 w-4" />
                    Brutto-Zusammensetzung
                  </h3>
                  <div className="bg-muted/30 rounded-lg p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span>Grundgehalt</span>
                      <span className="font-medium">{formatCurrency(Number(selectedEntry.base_salary))}</span>
                    </div>
                    {selectedEntry.bonuses.map((bonus, i) => (
                      bonus > 0 && (
                        <div key={i} className="flex justify-between items-center">
                          <span>{getBonusColumnName(i)}</span>
                          <span className="font-medium text-green-600">+{formatCurrency(Number(bonus))}</span>
                        </div>
                      )
                    ))}
                    {/* Platzierungsbonus - priorisiert ranking_position */}
                    {selectedEntry.ranking_position ? (
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-2">
                          Platzierungsbonus
                          {getRankingBadge(selectedEntry.ranking_position)}
                        </span>
                        <span className="font-medium text-green-600">+{formatCurrency(getRankingBonus(selectedEntry.ranking_position))}</span>
                      </div>
                    ) : projectConfig?.ranking_bonus_enabled ? (
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <Trophy className="h-4 w-4" />
                          Platzierungsbonus
                        </span>
                        <span className="text-sm text-muted-foreground italic">
                          Keine Platzierung vergeben
                        </span>
                      </div>
                    ) : null}
                    <Separator />
                    <div className="flex justify-between items-center text-lg font-bold">
                      <span>Bruttogehalt</span>
                      <span>{formatCurrency(selectedEntry.gross_salary)}</span>
                    </div>
                  </div>
                </div>

                {/* Abzüge */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-2">
                    <Minus className="h-4 w-4" />
                    Abzüge ({getTaxClassLabel(selectedEntry.tax_class)})
                  </h3>
                  <div className="bg-destructive/5 rounded-lg p-4 space-y-3">
                    {/* Rentenbeitrag */}
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-2">
                          <PiggyBank className="h-4 w-4 text-muted-foreground" />
                          Rentenbeitrag
                          <span className="text-xs text-muted-foreground">
                            ({selectedEntry.tax_class === 1 ? '5%' : '0%'} vom Brutto)
                          </span>
                        </span>
                        <span className="font-medium text-destructive">
                          -{formatCurrency(selectedEntry.pension_contribution)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground ml-6">
                        {formatCurrency(selectedEntry.gross_salary)} × {selectedEntry.tax_class === 1 ? '5%' : '0%'} = {formatCurrency(selectedEntry.pension_contribution)}
                      </p>
                    </div>

                    <Separator />

                    {/* Steuerbasis */}
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Steuerbasis (Brutto − Rente)</span>
                      <span>{formatCurrency(selectedEntry.tax_base)}</span>
                    </div>

                    <Separator />

                    {/* Einkommensteuer mit Berechnung */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-2">
                          <Receipt className="h-4 w-4 text-muted-foreground" />
                          Einkommensteuer (progressiv)
                        </span>
                        <span className="font-medium text-destructive">
                          -{formatCurrency(selectedEntry.income_tax)}
                        </span>
                      </div>
                      <div className="ml-6 text-xs text-muted-foreground space-y-1 bg-background/50 rounded p-2">
                        <div className="flex justify-between">
                          <span>0 − 250 EUR:</span>
                          <span>0% = 0,00 EUR</span>
                        </div>
                        <div className="flex justify-between">
                          <span>250 − 450 EUR:</span>
                          <span>8% = {formatCurrency(Math.min(Math.max(selectedEntry.tax_base - 250, 0), 200) * 0.08)}</span>
                        </div>
                        {selectedEntry.tax_base > 450 && (
                          <div className="flex justify-between">
                            <span>über 450 EUR ({formatCurrency(selectedEntry.tax_base - 450)}):</span>
                            <span>10% = {formatCurrency((selectedEntry.tax_base - 450) * 0.10)}</span>
                          </div>
                        )}
                        <Separator className="my-1" />
                        <div className="flex justify-between font-medium">
                          <span>Gesamt:</span>
                          <span>{formatCurrency(selectedEntry.income_tax)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Nettogehalt */}
                <div className="bg-primary/10 rounded-lg p-4">
                  <div className="flex justify-between items-center">
                    <span className="flex items-center gap-2 text-lg font-bold">
                      <Banknote className="h-5 w-5 text-primary" />
                      Nettogehalt
                    </span>
                    <span className="text-2xl font-bold text-primary">
                      {formatCurrency(selectedEntry.net_salary)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {formatCurrency(selectedEntry.gross_salary)} − {formatCurrency(selectedEntry.pension_contribution)} − {formatCurrency(selectedEntry.income_tax)} = {formatCurrency(selectedEntry.net_salary)}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Seitenkarte: Übersicht */}
            <div className="space-y-4">
              {/* Quick Stats */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Dieser Monat</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Brutto</span>
                    <span className="font-semibold">{formatCurrency(selectedEntry.gross_salary)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Abzüge</span>
                    <span className="font-semibold text-destructive">
                      −{formatCurrency(selectedEntry.pension_contribution + selectedEntry.income_tax)}
                    </span>
                  </div>
                  <Separator />
                  <div className="flex justify-between items-center">
                    <span className="font-medium">Netto</span>
                    <span className="text-xl font-bold text-primary">{formatCurrency(selectedEntry.net_salary)}</span>
                  </div>
                </CardContent>
              </Card>

              {/* Jahresübersicht */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-1">
                    <TrendingUp className="h-4 w-4" />
                    Jahresübersicht
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold text-primary">{formatCurrency(yearTotal)}</p>
                  <p className="text-xs text-muted-foreground">
                    Netto aus {salaryEntries.length} Monat(en)
                  </p>
                </CardContent>
              </Card>

              {/* Vorherige Monate */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Vorherige Monate</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {salaryEntries.slice(0, 6).map((entry) => (
                    <button
                      key={entry.id}
                      onClick={() => setSelectedMonth(entry.month.substring(0, 7))}
                      className={`w-full flex justify-between items-center p-2 rounded-lg text-sm transition-colors ${
                        entry.month.startsWith(selectedMonth) 
                          ? 'bg-primary/10 text-primary' 
                          : 'hover:bg-muted'
                      }`}
                    >
                      <span>{format(parseISO(entry.month), 'MMM yyyy', { locale: de })}</span>
                      <span className="flex items-center gap-1 font-medium">
                        {formatCurrency(entry.net_salary)}
                        <ChevronRight className="h-3 w-3" />
                      </span>
                    </button>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Hidden PDF Template */}
        {selectedEntry && (
          <div
            style={{
              position: "absolute",
              left: "-9999px",
              top: "-9999px",
              width: "794px",
              height: "1123px",
            }}
          >
            <SalaryPdfTemplate
              ref={templateRef}
              agentName={agentName}
              month={selectedMonth}
              taxClass={selectedEntry.tax_class}
              baseSalary={Number(selectedEntry.base_salary)}
              bonuses={getBonusesForPdf()}
              rankingPosition={selectedEntry.ranking_position}
              rankingBonus={getRankingBonus(selectedEntry.ranking_position)}
              grossSalary={selectedEntry.gross_salary}
              pensionContribution={selectedEntry.pension_contribution}
              taxBase={selectedEntry.tax_base}
              incomeTax={selectedEntry.income_tax}
              netSalary={selectedEntry.net_salary}
            />
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
