import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, ArrowLeft, AlertCircle, TrendingDown, TrendingUp as TrendUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { format, startOfWeek, endOfWeek, eachDayOfInterval, addDays, addMonths, startOfMonth } from "date-fns";
import { de } from "date-fns/locale";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DayDetailModal } from "@/components/forecast/DayDetailModal";

interface Project {
  id: string;
  name: string;
  description?: string;
}

interface DayForecast {
  date: string;
  requiredHours: number;
  plannedHours: number;
  actualHours: number;
  diff: number;
}

interface ForecastRequirement {
  id: string;
  required_monthly_hours: number;
  required_weekly_hours: number;
  sick_leave_rate: number;
  vacation_rate: number;
}

interface AgentHours {
  agent_id: string;
  agent_name: string;
  monthly_contract_hours: number;
}

export default function Forecast() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [forecasts, setForecasts] = useState<DayForecast[]>([]);
  const [currentWeek, setCurrentWeek] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [forecastReq, setForecastReq] = useState<ForecastRequirement | null>(null);
  const [agentHours, setAgentHours] = useState<AgentHours[]>([]);
  const [unavailableHours, setUnavailableHours] = useState(0);
  const [requiredMonthlyHours, setRequiredMonthlyHours] = useState(0);
  const [requiredWeeklyHours, setRequiredWeeklyHours] = useState(0);
  const [sickLeaveRate, setSickLeaveRate] = useState(0);
  const [vacationRate, setVacationRate] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => format(startOfMonth(new Date()), 'yyyy-MM-01'));
  const [selectedDayForDetail, setSelectedDayForDetail] = useState<Date | null>(null);
  
  // Generate month options (current + next 2 months)
  const monthOptions = [0, 1, 2].map(offset => {
    const date = addMonths(startOfMonth(new Date()), offset);
    return {
      value: format(date, 'yyyy-MM-01'),
      label: format(date, 'MMMM yyyy', { locale: de })
    };
  });

  useEffect(() => {
    if (projectId) {
      fetchData();
    }
  }, [projectId, currentWeek, selectedMonth]);

  const fetchData = async () => {
    try {
      setLoading(true);
      
      // Fetch project
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('id, name, description')
        .eq('id', projectId)
        .single();
      
      if (projectError) throw projectError;
      setProject(projectData);

      // Fetch forecast requirements
      const { data: forecastReqData } = await supabase
        .from('forecast_requirements')
        .select('*')
        .eq('project_id', projectId)
        .eq('month', selectedMonth)
        .maybeSingle();
      
      if (forecastReqData) {
        setForecastReq(forecastReqData);
        setRequiredMonthlyHours(forecastReqData.required_monthly_hours);
        setRequiredWeeklyHours(forecastReqData.required_weekly_hours);
        setSickLeaveRate(forecastReqData.sick_leave_rate || 0);
        setVacationRate(forecastReqData.vacation_rate || 0);
      } else {
        setForecastReq(null);
        setRequiredMonthlyHours(0);
        setRequiredWeeklyHours(0);
        setSickLeaveRate(0);
        setVacationRate(0);
      }

      // Fetch agent hours for this project
      const { data: projectAgentsData } = await supabase
        .from('project_agents')
        .select('agent_id')
        .eq('project_id', projectId);

      if (projectAgentsData && projectAgentsData.length > 0) {
        const agentIds = projectAgentsData.map(pa => pa.agent_id);
        
        const { data: usersData } = await supabase
          .from('users')
          .select('id, name, monthly_contract_hours')
          .in('id', agentIds);

        if (usersData) {
          const agents = usersData.map((user) => ({
            agent_id: user.id,
            agent_name: user.name,
            monthly_contract_hours: user.monthly_contract_hours || 160
          }));
          setAgentHours(agents);
        }
      } else {
        setAgentHours([]);
      }

      // Calculate unavailable hours from vacations and sick days for the selected month
      if (projectAgentsData && projectAgentsData.length > 0) {
        const agentIds = projectAgentsData.map(pa => pa.agent_id);
        const monthStart = new Date(selectedMonth);
        const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
        
        // Get approved vacations
        const { data: vacationsData } = await supabase
          .from('vacations')
          .select('agent_id, start_date, end_date')
          .in('agent_id', agentIds)
          .eq('status', 'approved')
          .lte('start_date', format(monthEnd, 'yyyy-MM-dd'))
          .gte('end_date', format(monthStart, 'yyyy-MM-dd'));

        // Get sick days
        const { data: sickDaysData } = await supabase
          .from('sick_days')
          .select('agent_id, date')
          .in('agent_id', agentIds)
          .gte('date', format(monthStart, 'yyyy-MM-dd'))
          .lte('date', format(monthEnd, 'yyyy-MM-dd'));

        // Calculate total unavailable hours
        let totalUnavailable = 0;
        
        // Count vacation days (8 hours per day)
        vacationsData?.forEach(vacation => {
          const start = new Date(vacation.start_date) > monthStart ? new Date(vacation.start_date) : monthStart;
          const end = new Date(vacation.end_date) < monthEnd ? new Date(vacation.end_date) : monthEnd;
          const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
          totalUnavailable += days * 8;
        });
        
        // Count sick days (8 hours per day)
        totalUnavailable += (sickDaysData?.length || 0) * 8;
        
        setUnavailableHours(totalUnavailable);
      } else {
        setUnavailableHours(0);
      }

      // Generate week days
      const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });
      const weekEnd = endOfWeek(currentWeek, { weekStartsOn: 1 });
      const days = eachDayOfInterval({ start: weekStart, end: weekEnd });

      // Calculate daily required hours from saved forecast requirements
      // Distribute over working days only (Monday-Saturday = 6 days, excluding Sunday)
      const workingDaysPerWeek = 6;
      const dailyRequiredHours = forecastReqData 
        ? Math.round((forecastReqData.required_weekly_hours / workingDaysPerWeek) * 10) / 10
        : 0;

      const dayForecastData = await Promise.all(
        days.map(async (day) => {
          const dateStr = format(day, 'yyyy-MM-dd');
          const dayOfWeek = day.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
          
          // Sunday should have 0 required hours
          const requiredHoursForDay = dayOfWeek === 0 ? 0 : dailyRequiredHours;

          // Get planned hours from weekly_schedules
          const { data: schedules } = await supabase
            .from('weekly_schedules')
            .select('agent_id, shift_type, shift_start, shift_end, day_off')
            .lte('week_start', dateStr)
            .gte('week_start', format(addDays(day, -6), 'yyyy-MM-dd'));

          const plannedHours = schedules?.reduce((sum, schedule) => {
            const dayOfWeek = day.getDay();
            
            // Skip if it's the agent's day off OR if it's Sunday (0)
            if (dayOfWeek === schedule.day_off || dayOfWeek === 0) return sum;
            
            if (schedule.shift_type === 'frueh') return sum + 8.5;
            if (schedule.shift_type === 'mittel') return sum + 8.5;
            if (schedule.shift_type === 'spaet') return sum + 8.5;
            if (schedule.shift_type === 'teilzeit') return sum + 6;
            if (schedule.shift_type === 'manuell' && schedule.shift_start && schedule.shift_end) {
              const start = new Date(`2000-01-01T${schedule.shift_start}`);
              const end = new Date(`2000-01-01T${schedule.shift_end}`);
              return sum + ((end.getTime() - start.getTime()) / (1000 * 60 * 60));
            }
            return sum + 8;
          }, 0) || 0;

          // Get actual hours from work_sessions
          const { data: sessions } = await supabase
            .from('work_sessions')
            .select('net_hours')
            .eq('project_id', projectId)
            .eq('date', dateStr);

          const actualHours = sessions?.reduce((sum, s) => sum + (s.net_hours || 0), 0) || 0;

          return {
            date: dateStr,
            requiredHours: requiredHoursForDay,
            plannedHours: Math.round(plannedHours * 10) / 10,
            actualHours: Math.round(actualHours * 10) / 10,
            diff: Math.round((plannedHours - requiredHoursForDay) * 10) / 10
          };
        })
      );

      setForecasts(dayForecastData);
    } catch (error) {
      console.error('Error fetching forecast data:', error);
      toast({
        title: "Fehler",
        description: "Forecast-Daten konnten nicht geladen werden.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const saveForecastRequirements = async () => {
    try {
      setIsSaving(true);
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!currentUser) throw new Error('User not found');

      const payload = {
        project_id: projectId,
        month: selectedMonth,
        required_monthly_hours: requiredMonthlyHours,
        required_weekly_hours: requiredWeeklyHours,
        sick_leave_rate: sickLeaveRate,
        vacation_rate: vacationRate,
        created_by: currentUser.id
      };

      if (forecastReq) {
        await supabase
          .from('forecast_requirements')
          .update({
            required_monthly_hours: requiredMonthlyHours,
            required_weekly_hours: requiredWeeklyHours,
            sick_leave_rate: sickLeaveRate,
            vacation_rate: vacationRate
          })
          .eq('id', forecastReq.id);
      } else {
        await supabase
          .from('forecast_requirements')
          .insert(payload);
      }

      toast({
        title: "Gespeichert",
        description: "Forecast-Anforderungen wurden aktualisiert."
      });

      fetchData();
    } catch (error) {
      console.error('Error saving forecast requirements:', error);
      toast({
        title: "Fehler",
        description: "Forecast-Anforderungen konnten nicht gespeichert werden.",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  const totalRequired = forecasts.reduce((sum, f) => sum + f.requiredHours, 0);
  const totalPlanned = forecasts.reduce((sum, f) => sum + f.plannedHours, 0);
  const totalActual = forecasts.reduce((sum, f) => sum + f.actualHours, 0);
  const totalDiff = totalPlanned - totalRequired;
  const totalAvailableHours = agentHours.reduce((sum, a) => sum + a.monthly_contract_hours, 0);
  
  // Calculate planned unavailable hours based on rates
  const plannedSickLeaveHours = (totalAvailableHours * (sickLeaveRate / 100));
  const plannedVacationHours = (totalAvailableHours * (vacationRate / 100));
  const totalPlannedUnavailable = plannedSickLeaveHours + plannedVacationHours;
  
  const actualAvailableHours = totalAvailableHours - unavailableHours - totalPlannedUnavailable;
  const weeklyAvailableHours = actualAvailableHours / 4.33; // Average weeks per month

  const getDiffColor = (diff: number) => {
    if (diff >= 0 && diff <= totalRequired * 0.2) return "text-green-600";
    if (diff < 0) return "text-red-600";
    return "text-blue-600";
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(`/wmf/project/${projectId}`)}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Forecast & Analyse</h1>
            <p className="text-muted-foreground mt-2">
              {project?.name} - Soll/Ist-Vergleich
            </p>
          </div>
        </div>

        {/* Forecast Requirements Input */}
        <Card>
          <CardHeader>
            <CardTitle>Forecast-Planung</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="selectedMonth">Monat auswählen</Label>
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger>
                    <SelectValue placeholder="Monat wählen" />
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
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="monthlyHours">Benötigte Stunden pro Monat</Label>
                  <Input
                    id="monthlyHours"
                    type="number"
                    value={requiredMonthlyHours}
                    onChange={(e) => setRequiredMonthlyHours(Number(e.target.value))}
                    placeholder="z.B. 3200"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="weeklyHours">Benötigte Stunden pro Woche</Label>
                  <Input
                    id="weeklyHours"
                    type="number"
                    value={requiredWeeklyHours}
                    onChange={(e) => setRequiredWeeklyHours(Number(e.target.value))}
                    placeholder="z.B. 800"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sickLeaveRate">Geplante Krankenquote (%)</Label>
                  <Input
                    id="sickLeaveRate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={sickLeaveRate}
                    onChange={(e) => setSickLeaveRate(Number(e.target.value))}
                    placeholder="z.B. 5"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vacationRate">Geplante Urlaubsquote (%)</Label>
                  <Input
                    id="vacationRate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={vacationRate}
                    onChange={(e) => setVacationRate(Number(e.target.value))}
                    placeholder="z.B. 8"
                  />
                </div>
              </div>
              <Button onClick={saveForecastRequirements} disabled={isSaving}>
                {isSaving ? 'Speichern...' : 'Speichern'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Summary: Saved Requirements vs Available Hours */}
        <Card>
          <CardHeader>
            <CardTitle>Übersicht - {format(new Date(selectedMonth), 'MMMM yyyy', { locale: de })}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Benötigte Stunden (gespeichert)</h3>
                <div className="space-y-2">
                  <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
                    <span className="text-sm font-medium">Pro Monat:</span>
                    <span className="text-2xl font-bold text-primary">
                      {forecastReq ? forecastReq.required_monthly_hours : 0}h
                    </span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
                    <span className="text-sm font-medium">Pro Woche:</span>
                    <span className="text-2xl font-bold text-primary">
                      {forecastReq ? forecastReq.required_weekly_hours : 0}h
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Verfügbare Agentenstunden</h3>
                <div className="space-y-2">
                  <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
                    <span className="text-sm font-medium">Vertraglich gesamt:</span>
                    <span className="text-xl font-bold text-muted-foreground">{totalAvailableHours}h</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-red-50 dark:bg-red-950/20 rounded-lg">
                    <span className="text-sm font-medium">Abwesend (Urlaub/Krank):</span>
                    <span className="text-xl font-bold text-red-600">-{unavailableHours}h</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg">
                    <span className="text-sm font-medium">Geplante Krankenquote ({sickLeaveRate}%):</span>
                    <span className="text-xl font-bold text-orange-600">-{Math.round(plannedSickLeaveHours)}h</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg">
                    <span className="text-sm font-medium">Geplante Urlaubsquote ({vacationRate}%):</span>
                    <span className="text-xl font-bold text-orange-600">-{Math.round(plannedVacationHours)}h</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-green-50 dark:bg-green-950/20 rounded-lg border-2 border-green-200 dark:border-green-800">
                    <span className="text-sm font-medium">Tatsächlich verfügbar:</span>
                    <span className="text-2xl font-bold text-green-600">{Math.round(actualAvailableHours)}h</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
                    <span className="text-sm font-medium">Ø pro Woche:</span>
                    <span className="text-2xl font-bold text-blue-600">{Math.round(weeklyAvailableHours)}h</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-muted rounded-lg">
                    <span className="text-sm font-medium">Anzahl Agenten:</span>
                    <span className="text-xl font-bold">{agentHours.length}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Comparison */}
            {forecastReq && (
              <div className="mt-6 p-4 bg-accent rounded-lg">
                <h4 className="font-semibold mb-2">Vergleich</h4>
                <div className="grid gap-2 md:grid-cols-2">
                  <div className="flex justify-between">
                    <span>Monatliche Differenz:</span>
                    <span className={`font-bold ${
                      actualAvailableHours >= forecastReq.required_monthly_hours 
                        ? 'text-green-600' 
                        : 'text-red-600'
                    }`}>
                      {actualAvailableHours >= forecastReq.required_monthly_hours ? '+' : ''}
                      {actualAvailableHours - forecastReq.required_monthly_hours}h
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Wöchentliche Differenz:</span>
                    <span className={`font-bold ${
                      weeklyAvailableHours >= forecastReq.required_weekly_hours 
                        ? 'text-green-600' 
                        : 'text-red-600'
                    }`}>
                      {weeklyAvailableHours >= forecastReq.required_weekly_hours ? '+' : ''}
                      {Math.round(weeklyAvailableHours - forecastReq.required_weekly_hours)}h
                    </span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Summary Cards */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Forecast (Soll)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{Math.round(totalRequired)}h</div>
              <p className="text-xs text-muted-foreground">Benötigte Stunden</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Geplant</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{Math.round(totalPlanned)}h</div>
              <p className="text-xs text-muted-foreground">In Schichtplänen</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Tatsächlich</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-600">{Math.round(totalActual)}h</div>
              <p className="text-xs text-muted-foreground">Gearbeitet</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Differenz</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${getDiffColor(totalDiff)}`}>
                {totalDiff > 0 ? '+' : ''}{Math.round(totalDiff)}h
              </div>
              <p className="text-xs text-muted-foreground">
                {totalDiff >= 0 ? 'Über Soll' : 'Unter Soll'}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Weekly Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Wochenübersicht - KW {format(currentWeek, 'w', { locale: de })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-4">Datum</th>
                    <th className="text-right py-3 px-4">Forecast (Soll)</th>
                    <th className="text-right py-3 px-4">Geplant</th>
                    <th className="text-right py-3 px-4">Tatsächlich</th>
                    <th className="text-right py-3 px-4">Differenz</th>
                    <th className="text-center py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {forecasts.map((forecast) => {
                    const date = new Date(forecast.date);
                    const isPast = date < new Date(new Date().setHours(0, 0, 0, 0));
                    
                    return (
                      <tr 
                        key={forecast.date} 
                        className="border-b hover:bg-accent/50 cursor-pointer transition-colors"
                        onClick={() => setSelectedDayForDetail(date)}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium">
                            {format(date, 'EEEE', { locale: de })}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {format(date, 'dd.MM.yyyy', { locale: de })}
                          </div>
                        </td>
                        <td className="text-right py-3 px-4 font-semibold">
                          {forecast.requiredHours}h
                        </td>
                        <td className="text-right py-3 px-4 text-blue-600 font-semibold">
                          {forecast.plannedHours}h
                        </td>
                        <td className="text-right py-3 px-4 text-purple-600 font-semibold">
                          {forecast.actualHours}h
                        </td>
                        <td className={`text-right py-3 px-4 font-bold ${getDiffColor(forecast.diff)}`}>
                          {forecast.diff > 0 ? '+' : ''}{forecast.diff}h
                        </td>
                        <td className="text-center py-3 px-4">
                          {forecast.diff >= 0 && forecast.diff <= forecast.requiredHours * 0.2 ? (
                            <div className="flex items-center justify-center gap-1 text-green-600">
                              <TrendUp className="h-4 w-4" />
                              <span className="text-xs">Optimal</span>
                            </div>
                          ) : forecast.diff < 0 ? (
                            <div className="flex items-center justify-center gap-1 text-red-600">
                              <TrendingDown className="h-4 w-4" />
                              <span className="text-xs">Unterbesetzt</span>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1 text-blue-600">
                              <AlertCircle className="h-4 w-4" />
                              <span className="text-xs">Überbesetzt</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 font-bold">
                  <tr>
                    <td className="py-3 px-4">Gesamt</td>
                    <td className="text-right py-3 px-4">{Math.round(totalRequired)}h</td>
                    <td className="text-right py-3 px-4 text-blue-600">{Math.round(totalPlanned)}h</td>
                    <td className="text-right py-3 px-4 text-purple-600">{Math.round(totalActual)}h</td>
                    <td className={`text-right py-3 px-4 ${getDiffColor(totalDiff)}`}>
                      {totalDiff > 0 ? '+' : ''}{Math.round(totalDiff)}h
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Day Detail Modal */}
      {selectedDayForDetail && projectId && (
        <DayDetailModal
          projectId={projectId}
          date={selectedDayForDetail}
          onClose={() => setSelectedDayForDetail(null)}
        />
      )}
    </DashboardLayout>
  );
}
