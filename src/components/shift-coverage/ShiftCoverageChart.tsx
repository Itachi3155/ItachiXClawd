import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DayTimelineChart } from './DayTimelineChart';
import { WeekHeatmapChart } from './WeekHeatmapChart';
import { DistributionStatsCards } from './DistributionStatsCards';
import { HourDetailModal } from './HourDetailModal';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { supabase } from '@/integrations/supabase/client';
import { HourlyDistribution, WeeklyDistributionCell, DistributionStats } from './types';
import { aggregateWeeklyDistribution, getWeekStart, calculateThresholds, getDistributionStatus, getDistributionStatusHybrid } from '@/lib/utils/coverageUtils';
import { format, addDays } from 'date-fns';
import { de } from 'date-fns/locale';
import { toast } from 'sonner';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ShiftCoverageChartProps {
  projectId: string;
  selectedDate: Date;
}

export function ShiftCoverageChart({ projectId, selectedDate }: ShiftCoverageChartProps) {
  const [view, setView] = useState<'day' | 'week'>('day');
  const [loading, setLoading] = useState(true);
  const [dayDistribution, setDayDistribution] = useState<HourlyDistribution[]>([]);
  const [weekDistribution, setWeekDistribution] = useState<WeeklyDistributionCell[]>([]);
  const [stats, setStats] = useState<DistributionStats | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedHour, setSelectedHour] = useState<string | null>(null);
  const [modalDate, setModalDate] = useState<Date>(selectedDate);
  const [peakTimeDefinitions, setPeakTimeDefinitions] = useState<any[]>([]);
  const [dailyAdjustments, setDailyAdjustments] = useState<any[]>([]);

  // Fetch day distribution data
  const fetchDayDistribution = async () => {
    try {
      setLoading(true);
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const dayOfWeek = selectedDate.getDay() === 0 ? 7 : selectedDate.getDay();
      
      // Fetch peak time definitions
      const { data: peakTimes } = await supabase
        .from('peak_time_definitions')
        .select('*')
        .eq('project_id', projectId)
        .eq('active', true)
        .contains('applies_to_days', [dayOfWeek]);
      
      setPeakTimeDefinitions(peakTimes || []);
      
      // Fetch daily adjustments
      const { data: adjustments } = await supabase
        .from('daily_shift_adjustments')
        .select('*')
        .eq('project_id', projectId)
        .eq('date', dateStr);
      
      setDailyAdjustments(adjustments || []);
      
      const { data, error } = await supabase.rpc('get_agent_distribution_status', {
        p_project_id: projectId,
        p_date: dateStr
      });

      if (error) throw error;

      if (!data || data.length === 0) {
        setDayDistribution([]);
        setStats(null);
        return;
      }

      // RPC-Funktion liefert bereits korrekt gefilterte Daten (08:00-20:00)
      const distribution: HourlyDistribution[] = data.map((row: any) => {
        return {
          hour: row.hour,
          hourLabel: row.hour.substring(0, 5), // "08:00" instead of "08-09"
          agents_working: row.agents_working,
          total_agents: row.total_agents,
          distribution: row.distribution_percent,
          status: 'balanced' as const // Will be updated below
        };
      });

      // Apply hybrid status calculation with peak times (30-min precision)
      distribution.forEach(item => {
        // Convert "08:30" to "08:30:00" for precise time comparison
        const hourTime = `${item.hour}:00`;
        
        // Find matching peak time
        const peakTime = (peakTimes || []).find((pt: any) => 
          hourTime >= pt.time_start && hourTime < pt.time_end
        );
        
        // Check for daily adjustment (overrides peak time)
        const adjustment = (adjustments || []).find((adj: any) =>
          hourTime >= adj.time_start && hourTime < adj.time_end
        );
        
        const requiredAgents = adjustment?.adjusted_required_agents || peakTime?.required_agents;
        
        item.required_agents = requiredAgents;
        item.coverage_percent = requiredAgents 
          ? Math.round((item.agents_working / requiredAgents) * 100)
          : undefined;
        
        item.status = getDistributionStatusHybrid(
          item.agents_working,
          item.total_agents,
          requiredAgents
        );
      });

      setDayDistribution(distribution);

      // Calculate stats
      const peakHour = distribution.reduce((max, curr) => 
        curr.distribution > max.distribution ? curr : max
      );
      const lowestHour = distribution.reduce((min, curr) => 
        curr.distribution < min.distribution ? curr : min
      );

      setStats({
        total_agents: data[0].total_agents,
        time_range: {
          min: data[0].earliest_shift,
          max: data[0].latest_shift
        },
        peak_hour: peakHour.hour,
        lowest_hour: lowestHour.hour,
        average_distribution: distribution.reduce((sum, h) => sum + h.distribution, 0) / distribution.length
      });
    } catch (error) {
      console.error('Error fetching day distribution:', error);
      toast.error('Fehler beim Laden der Tagesansicht');
    } finally {
      setLoading(false);
    }
  };

  // Fetch week distribution data with peak times
  const fetchWeekDistribution = async () => {
    try {
      setLoading(true);
      const weekStart = getWeekStart(selectedDate);
      const weeklyData = new Map<string, HourlyDistribution[]>();

      // Fetch data for all 7 days
      for (let i = 0; i < 7; i++) {
        const date = addDays(weekStart, i);
        const dateStr = format(date, 'yyyy-MM-dd');
        const dayOfWeek = date.getDay() === 0 ? 7 : date.getDay();
        
        // Fetch peak time definitions for this day
        const { data: peakTimes } = await supabase
          .from('peak_time_definitions')
          .select('*')
          .eq('project_id', projectId)
          .eq('active', true)
          .contains('applies_to_days', [dayOfWeek]);
        
        // Fetch daily adjustments
        const { data: adjustments } = await supabase
          .from('daily_shift_adjustments')
          .select('*')
          .eq('project_id', projectId)
          .eq('date', dateStr);
        
        const { data, error } = await supabase.rpc('get_agent_distribution_status', {
          p_project_id: projectId,
          p_date: dateStr
        });

        if (error) throw error;

        if (data && data.length > 0) {
          // Extract earliest_shift and latest_shift for this specific day
          const earliestShift = data[0]?.earliest_shift || '00:00';
          const [earliestHour, earliestMin] = earliestShift.split(':').map(Number);
          const minTimeInMinutes = earliestHour * 60 + earliestMin;
          
          const latestShift = data[0]?.latest_shift || '23:59';
          const [latestHour, latestMin] = latestShift.split(':').map(Number);
          const maxTimeInMinutes = latestHour * 60 + latestMin;
          
          // Filter data to only include slots within shift range
          const filteredData = data.filter((row: any) => {
            const [hourStr, minuteStr] = row.hour.split(':');
            const hour = parseInt(hourStr);
            const minute = parseInt(minuteStr || '0');
            const timeInMinutes = hour * 60 + minute;
            return timeInMinutes >= minTimeInMinutes && timeInMinutes <= maxTimeInMinutes;
          });

          const distribution: HourlyDistribution[] = filteredData.map((row: any) => {
            const hourTime = `${row.hour}:00`;
            
            // Find matching peak time
            const peakTime = (peakTimes || []).find((pt: any) => 
              hourTime >= pt.time_start && hourTime < pt.time_end
            );
            
            // Check for daily adjustment (overrides peak time)
            const adjustment = (adjustments || []).find((adj: any) =>
              hourTime >= adj.time_start && hourTime < adj.time_end
            );
            
            const requiredAgents = adjustment?.adjusted_required_agents || peakTime?.required_agents;
            
            return {
              hour: row.hour, // Keep "08:30" format
              agents_working: row.agents_working,
              total_agents: row.total_agents,
              distribution: row.distribution_percent,
              required_agents: requiredAgents,
              coverage_percent: requiredAgents 
                ? Math.round((row.agents_working / requiredAgents) * 100)
                : undefined,
              status: getDistributionStatusHybrid(
                row.agents_working,
                row.total_agents,
                requiredAgents
              )
            };
          });

          weeklyData.set(dateStr, distribution);
        }
      }

      const weekData = aggregateWeeklyDistribution(weeklyData, weekStart);
      setWeekDistribution(weekData);
    } catch (error) {
      console.error('Error fetching week distribution:', error);
      toast.error('Fehler beim Laden der Wochenansicht');
    } finally {
      setLoading(false);
    }
  };

  // Load data when view or date changes
  useEffect(() => {
    if (view === 'day') {
      fetchDayDistribution();
    } else {
      fetchWeekDistribution();
    }
  }, [projectId, selectedDate, view]);

  // Real-time updates
  useEffect(() => {
    if (!autoRefresh) return;

    const channel = supabase
      .channel('shift-distribution-realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'weekly_schedules'
        },
        (payload) => {
          console.log('Weekly schedule changed:', payload);
          
          if (view === 'day') {
            fetchDayDistribution();
          } else {
            fetchWeekDistribution();
          }
          
          toast.info('Schichtplan wurde aktualisiert', {
            duration: 3000
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'shift_overrides'
        },
        (payload) => {
          console.log('Shift override changed:', payload);
          
          if (view === 'day') {
            fetchDayDistribution();
          } else {
            fetchWeekDistribution();
          }
          
          toast.info('Schichtplan wurde aktualisiert', {
            duration: 3000
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, selectedDate, view, autoRefresh]);

  const handleHourClick = (hour: string) => {
    setSelectedHour(hour);
    setModalDate(selectedDate);
  };

  const handleCellClick = (day: string, timeSlot: string, cellDate: Date) => {
    setSelectedHour(timeSlot);
    setModalDate(cellDate);
  };

  const handleRefresh = () => {
    if (view === 'day') {
      fetchDayDistribution();
    } else {
      fetchWeekDistribution();
    }
    toast.success('Daten aktualisiert');
  };

  return (
    <div className="space-y-4">
      <Tabs value={view} onValueChange={(v) => setView(v as 'day' | 'week')}>
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="day">Tagesansicht</TabsTrigger>
            <TabsTrigger value="week">Wochenansicht</TabsTrigger>
          </TabsList>
          
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant={autoRefresh ? 'default' : 'outline'}
              size="sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
            >
              {autoRefresh ? 'Auto-Refresh' : 'Manuell'}
            </Button>
          </div>
        </div>

        <TabsContent value="day" className="mt-4">
          {!loading && dayDistribution.length > 0 && (
            <DistributionStatsCards data={dayDistribution} />
          )}
          
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Agent-Verteilung für {format(selectedDate, 'EEEE, dd. MMMM yyyy', { locale: de })}</span>
                {stats && (
                  <div className="flex gap-4 text-sm font-normal text-muted-foreground">
                    <span>{stats.total_agents} Agenten geplant</span>
                    <span>Zeitfenster: {stats.time_range.min}-{stats.time_range.max}</span>
                  </div>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center h-[400px]">
                  <LoadingSpinner />
                </div>
              ) : dayDistribution.length === 0 ? (
                <div className="flex items-center justify-center h-[400px] text-muted-foreground">
                  Keine Schichten für diesen Tag geplant
                </div>
              ) : (
                <DayTimelineChart data={dayDistribution} onHourClick={handleHourClick} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="week" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Wochen-Heatmap (KW {format(getWeekStart(selectedDate), 'I', { locale: de })})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <LoadingSpinner />
                </div>
              ) : weekDistribution.length === 0 ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                  Keine Schichten für diese Woche geplant
                </div>
              ) : (
                <WeekHeatmapChart data={weekDistribution} onCellClick={handleCellClick} />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {selectedHour && (
        <HourDetailModal
          hour={selectedHour}
          projectId={projectId}
          date={modalDate}
          onClose={() => setSelectedHour(null)}
        />
      )}
    </div>
  );
}
