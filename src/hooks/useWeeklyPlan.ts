import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { startOfWeek, endOfWeek, eachDayOfInterval, format } from 'date-fns';
import { de } from 'date-fns/locale';

export interface PlannedDay {
  date: string;
  planned_hours: number;
  shift_type: string;
  shift_start: string | null;
  shift_end: string | null;
  is_day_off: boolean;
}

export function useWeeklyPlan() {
  const { user } = useAuth();
  const [plannedDays, setPlannedDays] = useState<PlannedDay[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchWeeklyPlan();
    }
  }, [user]);

  // Realtime-Subscription für weekly_schedules-Updates
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('weekly-plan-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'weekly_schedules'
        },
        () => {
          console.log('Weekly plan updated via realtime');
          fetchWeeklyPlan();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const fetchWeeklyPlan = async () => {
    setLoading(true);
    try {
      // Get current user's agent ID
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user!.id)
        .single();

      if (!userData) {
        setPlannedDays([]);
        return;
      }

      // Get current week range
      const today = new Date();
      const weekStart = startOfWeek(today, { weekStartsOn: 1 });
      const weekEnd = endOfWeek(today, { weekStartsOn: 1 });

      // Get weekly schedule for current week
      const { data: scheduleData, error: scheduleError } = await supabase
        .from('weekly_schedules')
        .select('*')
        .eq('agent_id', userData.id)
        .lte('week_start', format(weekEnd, 'yyyy-MM-dd'))
        .gte('week_start', format(new Date(weekStart.getTime() - 7 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'))
        .order('week_start', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (scheduleError) {
        console.error('Error fetching schedule:', scheduleError);
      }

      // Generate all days of the week
      const daysOfWeek = eachDayOfInterval({ start: weekStart, end: weekEnd });
      
      const planned: PlannedDay[] = daysOfWeek.map((day) => {
        const dayOfWeek = day.getDay(); // 0 = Sunday, 1 = Monday, etc.
        const isoDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek; // Convert to ISO (1 = Monday, 7 = Sunday)
        
        if (!scheduleData) {
          return {
            date: format(day, 'yyyy-MM-dd'),
            planned_hours: 0,
            shift_type: 'nicht_geplant',
            shift_start: null,
            shift_end: null,
            is_day_off: true,
          };
        }

        // Check if day is off using work_days array (preferred) or fallback to day_off
        const isDayOff = scheduleData.work_days 
          ? !scheduleData.work_days.includes(isoDayOfWeek)
          : scheduleData.day_off === isoDayOfWeek;
        
        if (isDayOff) {
          return {
            date: format(day, 'yyyy-MM-dd'),
            planned_hours: 0,
            shift_type: 'frei',
            shift_start: null,
            shift_end: null,
            is_day_off: true,
          };
        }

        // Calculate planned hours based on shift type
        let plannedHours = 8.0;
        let shiftStart = scheduleData.shift_start;
        let shiftEnd = scheduleData.shift_end;

        const shiftType = scheduleData.shift_type.toLowerCase();
        
        if (shiftType === 'frueh' || shiftType === 'frühschicht') {
          plannedHours = 8.0; // Net hours without unpaid break
          shiftStart = scheduleData.shift_start || '08:00';
          shiftEnd = scheduleData.shift_end || '16:30';
        } else if (shiftType === 'mittel' || shiftType === 'mittelschicht') {
          plannedHours = 8.0; // Net hours without unpaid break
          shiftStart = scheduleData.shift_start || '09:30';
          shiftEnd = scheduleData.shift_end || '18:00';
        } else if (shiftType === 'spaet' || shiftType === 'spätschicht') {
          plannedHours = 8.0; // Net hours without unpaid break
          shiftStart = scheduleData.shift_start || '11:30';
          shiftEnd = scheduleData.shift_end || '20:00';
        } else if (shiftType === 'teilzeit') {
          plannedHours = 6.0;
        }

        return {
          date: format(day, 'yyyy-MM-dd'),
          planned_hours: plannedHours,
          shift_type: scheduleData.shift_type,
          shift_start: shiftStart,
          shift_end: shiftEnd,
          is_day_off: false,
        };
      });

      setPlannedDays(planned);
    } catch (error) {
      console.error('Error fetching weekly plan:', error);
      setPlannedDays([]);
    } finally {
      setLoading(false);
    }
  };

  return { plannedDays, loading, refetch: fetchWeeklyPlan };
}
