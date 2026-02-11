import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, X, Palmtree, RefreshCw } from "lucide-react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isWeekend, getDay } from "date-fns";
import { de } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

interface VacationRequest {
  id: string;
  agent_id: string;
  start_date: string;
  end_date: string;
  reason?: string;
  status: 'requested' | 'approved' | 'rejected';
  wmf_feedback?: string;
  agent_name: string;
}

const MONTH_NAMES = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember"
];

const WEEKDAY_NAMES = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export default function TeamVacationOverview() {
  const { profile } = useAuth();
  const [vacationRequests, setVacationRequests] = useState<VacationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<Date | null>(null);

  useEffect(() => {
    if (profile?.id) {
      fetchVacationData();
    }
  }, [profile, selectedYear]);

  const fetchVacationData = async () => {
    try {
      setLoading(true);

      // Get projects where user is teamleader
      const { data: teamleaderProjects, error: projectsError } = await supabase
        .from('project_teamleaders')
        .select('project_id')
        .eq('teamleader_id', profile!.id);

      if (projectsError) throw projectsError;

      if (!teamleaderProjects || teamleaderProjects.length === 0) {
        setVacationRequests([]);
        setLoading(false);
        return;
      }

      const projectIds = teamleaderProjects.map(p => p.project_id);

      // Get all vacation requests for agents in those projects for the selected year
      const yearStart = `${selectedYear}-01-01`;
      const yearEnd = `${selectedYear}-12-31`;

      const { data: vacations, error: vacationsError } = await supabase
        .from('vacations')
        .select(`
          id,
          agent_id,
          start_date,
          end_date,
          reason,
          status,
          wmf_feedback,
          users!vacations_agent_id_fkey(name)
        `)
        .in('project_id', projectIds)
        .gte('end_date', yearStart)
        .lte('start_date', yearEnd);

      if (vacationsError) throw vacationsError;

      const formattedRequests: VacationRequest[] = (vacations || []).map((v: any) => ({
        id: v.id,
        agent_id: v.agent_id,
        start_date: v.start_date,
        end_date: v.end_date,
        reason: v.reason,
        status: v.status,
        wmf_feedback: v.wmf_feedback,
        agent_name: v.users?.name || 'Unbekannt'
      }));

      setVacationRequests(formattedRequests);
    } catch (error) {
      console.error('Error fetching vacation data:', error);
      toast({
        title: "Fehler",
        description: "Urlaubsdaten konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  // Create a map of dates to vacation statuses
  const vacationsByDate = (() => {
    const map = new Map<string, { status: 'requested' | 'approved' | 'rejected'; requests: VacationRequest[] }>();
    
    vacationRequests.forEach(request => {
      const start = new Date(request.start_date);
      const end = new Date(request.end_date);
      const days = eachDayOfInterval({ start, end });
      
      days.forEach(day => {
        const dateKey = format(day, 'yyyy-MM-dd');
        const existing = map.get(dateKey);
        
        if (!existing) {
          map.set(dateKey, { status: request.status, requests: [request] });
        } else {
          existing.requests.push(request);
          // Priority: approved > requested > rejected
          if (request.status === 'approved') {
            existing.status = 'approved';
          } else if (request.status === 'requested' && existing.status !== 'approved') {
            existing.status = 'requested';
          }
        }
      });
    });
    
    return map;
  })();

  // Get vacation count per status for a month
  const getMonthStats = (monthIndex: number) => {
    const monthStart = new Date(selectedYear, monthIndex, 1);
    const monthEnd = endOfMonth(monthStart);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    
    let approved = 0;
    let requested = 0;
    let rejected = 0;
    
    days.forEach(day => {
      const dateKey = format(day, 'yyyy-MM-dd');
      const vacation = vacationsByDate.get(dateKey);
      if (vacation) {
        if (vacation.status === 'approved') approved++;
        else if (vacation.status === 'requested') requested++;
        else if (vacation.status === 'rejected') rejected++;
      }
    });
    
    return { approved, requested, rejected };
  };

  // Render a mini calendar for a month
  const renderMiniMonth = (monthIndex: number) => {
    const monthStart = new Date(selectedYear, monthIndex, 1);
    const monthEnd = endOfMonth(monthStart);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    const stats = getMonthStats(monthIndex);
    
    const firstDayOfWeek = getDay(monthStart);
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
    
    return (
      <Card 
        key={monthIndex}
        className={cn(
          "cursor-pointer hover:shadow-lg transition-all hover:border-primary/50",
          selectedMonth && selectedMonth.getMonth() === monthIndex && "ring-2 ring-primary"
        )}
        onClick={() => setSelectedMonth(monthStart)}
      >
        <CardHeader className="py-2 px-3">
          <CardTitle className="text-sm font-medium text-center">
            {MONTH_NAMES[monthIndex]}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-2">
          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {WEEKDAY_NAMES.map(day => (
              <div key={day} className="text-[10px] text-center text-muted-foreground font-medium">
                {day}
              </div>
            ))}
          </div>
          
          {/* Days grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="h-5" />
            ))}
            
            {days.map(day => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const vacation = vacationsByDate.get(dateKey);
              const isWeekendDay = isWeekend(day);
              
              return (
                <div
                  key={dateKey}
                  className={cn(
                    "h-5 w-5 flex items-center justify-center text-[10px] rounded-sm",
                    isWeekendDay && "text-muted-foreground",
                    vacation?.status === 'approved' && "bg-green-500 text-white",
                    vacation?.status === 'requested' && "bg-yellow-500 text-white",
                    vacation?.status === 'rejected' && "bg-red-500 text-white"
                  )}
                >
                  {format(day, 'd')}
                </div>
              );
            })}
          </div>
          
          {/* Status summary */}
          <div className="flex justify-center gap-1 mt-2">
            {stats.approved > 0 && (
              <Badge variant="outline" className="text-[10px] px-1 py-0 bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-green-300">
                {stats.approved}
              </Badge>
            )}
            {stats.requested > 0 && (
              <Badge variant="outline" className="text-[10px] px-1 py-0 bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border-yellow-300">
                {stats.requested}
              </Badge>
            )}
            {stats.rejected > 0 && (
              <Badge variant="outline" className="text-[10px] px-1 py-0 bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 border-red-300">
                {stats.rejected}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  // Render detailed month view
  const renderDetailedMonth = () => {
    if (!selectedMonth) return null;
    
    const monthStart = startOfMonth(selectedMonth);
    const monthEnd = endOfMonth(selectedMonth);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    const firstDayOfWeek = getDay(monthStart);
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
    
    // Get unique vacation requests for this month
    const monthRequests = new Map<string, VacationRequest>();
    days.forEach(day => {
      const dateKey = format(day, 'yyyy-MM-dd');
      const vacation = vacationsByDate.get(dateKey);
      if (vacation) {
        vacation.requests.forEach(req => {
          monthRequests.set(req.id, req);
        });
      }
    });
    
    return (
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              {format(selectedMonth, 'MMMM yyyy', { locale: de })}
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setSelectedMonth(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Large calendar view */}
          <div className="grid grid-cols-7 gap-1 mb-4">
            {WEEKDAY_NAMES.map(day => (
              <div key={day} className="text-xs text-center text-muted-foreground font-medium py-2">
                {day}
              </div>
            ))}
            
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="h-10" />
            ))}
            
            {days.map(day => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const vacation = vacationsByDate.get(dateKey);
              const isWeekendDay = isWeekend(day);
              
              return (
                <div
                  key={dateKey}
                  className={cn(
                    "h-10 flex items-center justify-center text-sm rounded-md border",
                    isWeekendDay && "text-muted-foreground bg-muted/50",
                    vacation?.status === 'approved' && "bg-green-500 text-white border-green-600",
                    vacation?.status === 'requested' && "bg-yellow-500 text-white border-yellow-600",
                    vacation?.status === 'rejected' && "bg-red-500 text-white border-red-600",
                    !vacation && !isWeekendDay && "border-border"
                  )}
                  title={vacation?.requests.map(r => `${r.agent_name} (${r.status})`).join(', ')}
                >
                  {format(day, 'd')}
                </div>
              );
            })}
          </div>
          
          {/* Vacation list for this month */}
          {monthRequests.size > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Urlaube in diesem Monat:</h4>
              {Array.from(monthRequests.values()).map(request => (
                <div 
                  key={request.id}
                  className={cn(
                    "flex items-center justify-between p-2 rounded-md text-sm",
                    request.status === 'approved' && "bg-green-100 dark:bg-green-900/30",
                    request.status === 'requested' && "bg-yellow-100 dark:bg-yellow-900/30",
                    request.status === 'rejected' && "bg-red-100 dark:bg-red-900/30"
                  )}
                >
                  <div>
                    <span className="font-medium">{request.agent_name}</span>
                    <span className="text-muted-foreground ml-2">
                      {format(new Date(request.start_date), 'dd.MM.')} - {format(new Date(request.end_date), 'dd.MM.yyyy')}
                    </span>
                  </div>
                  <Badge 
                    variant="outline"
                    className={cn(
                      request.status === 'approved' && "bg-green-500 text-white",
                      request.status === 'requested' && "bg-yellow-500 text-white",
                      request.status === 'rejected' && "bg-red-500 text-white"
                    )}
                  >
                    {request.status === 'approved' ? 'Genehmigt' : request.status === 'requested' ? 'Ausstehend' : 'Abgelehnt'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
          
          {monthRequests.size === 0 && (
            <p className="text-center text-muted-foreground py-4">
              Keine Urlaubsanträge in diesem Monat.
            </p>
          )}
        </CardContent>
      </Card>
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
          title="Team-Urlaubsübersicht"
          subtitle="Jahreskalender der Urlaubsanträge Ihres Teams"
          icon={Palmtree}
        >
          <Button 
            variant="outline" 
            size="sm" 
            onClick={fetchVacationData}
            className="gap-2 bg-white/20 border-white/30 text-white hover:bg-white/30"
          >
            <RefreshCw className="h-4 w-4" />
            Aktualisieren
          </Button>
        </AgentPageHeader>

        <Card>
          <CardContent className="pt-6">
            {/* Year navigation */}
            <div className="flex items-center justify-between mb-4">
              <Button variant="outline" size="sm" onClick={() => setSelectedYear(y => y - 1)}>
                <ChevronLeft className="h-4 w-4 mr-1" />
                {selectedYear - 1}
              </Button>
              <h2 className="text-xl font-semibold">{selectedYear}</h2>
              <Button variant="outline" size="sm" onClick={() => setSelectedYear(y => y + 1)}>
                {selectedYear + 1}
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
            
            {/* Legend */}
            <div className="flex items-center gap-4 justify-center mb-4">
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded-sm bg-green-500" />
                <span className="text-sm">Genehmigt</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded-sm bg-yellow-500" />
                <span className="text-sm">Ausstehend</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded-sm bg-red-500" />
                <span className="text-sm">Abgelehnt</span>
              </div>
            </div>
            
            {/* Months grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {Array.from({ length: 12 }, (_, i) => renderMiniMonth(i))}
            </div>
            
            {/* Detailed month view */}
            {renderDetailedMonth()}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
