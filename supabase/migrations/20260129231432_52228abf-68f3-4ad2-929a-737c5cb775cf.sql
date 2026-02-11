-- Fix planned_hours calculation: subtract planned break from shift duration
-- Priority: shift_overrides > weekly_schedules

CREATE OR REPLACE FUNCTION public.calculate_work_hours(session_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  session_record RECORD;
  shift_override_record RECORD;
  weekly_schedule_record RECORD;
  gross_minutes NUMERIC;
  pause_small_minutes NUMERIC;
  pause_large_minutes NUMERIC;
  total_pause_minutes NUMERIC;
  productive_minutes NUMERIC;
  net_minutes NUMERIC;
  net_hours_calc NUMERIC;
  productive_hours_calc NUMERIC;
  planned_hours_value NUMERIC;
  delta_hours_calc NUMERIC;
  shift_duration_minutes NUMERIC;
  planned_break_minutes NUMERIC;
  session_day_of_week INTEGER;
BEGIN
  SELECT * INTO session_record FROM work_sessions WHERE id = session_id;
  
  IF session_record.start_time IS NULL OR session_record.end_time IS NULL THEN
    UPDATE work_sessions 
    SET 
      gross_hours = 0,
      net_hours = 0,
      productive_hours = 0,
      delta_hours = 0 - COALESCE(planned_hours, 0),
      updated_at = now()
    WHERE id = session_id;
    RETURN;
  END IF;
  
  -- Calculate gross hours (total time from start to end)
  gross_minutes := EXTRACT(EPOCH FROM (session_record.end_time - session_record.start_time)) / 60;
  
  -- Get pause totals from JSONB arrays (already in minutes)
  pause_small_minutes := COALESCE(session_record.pause_small_total_minutes, 0);
  pause_large_minutes := COALESCE(session_record.pause_large_total_minutes, 0);
  
  -- Productive hours = gross hours - ALL pauses (small + large)
  total_pause_minutes := pause_small_minutes + pause_large_minutes;
  productive_minutes := GREATEST(0, gross_minutes - total_pause_minutes);
  productive_hours_calc := productive_minutes / 60.0;
  
  -- Net hours = gross hours - large pause (small pause is paid)
  net_minutes := GREATEST(0, gross_minutes - pause_large_minutes);
  net_hours_calc := net_minutes / 60.0;
  
  -- ============================================================================
  -- CALCULATE PLANNED HOURS FROM SHIFT SCHEDULE (minus planned break!)
  -- Priority: 1. shift_overrides, 2. weekly_schedules, 3. fallback 8h
  -- ============================================================================
  
  planned_hours_value := NULL;
  planned_break_minutes := 0;
  
  -- 1. Check shift_overrides for this agent/date
  SELECT * INTO shift_override_record
  FROM shift_overrides
  WHERE agent_id = session_record.agent_id
    AND date = session_record.date
  LIMIT 1;
  
  IF FOUND AND shift_override_record.shift_start IS NOT NULL AND shift_override_record.shift_end IS NOT NULL THEN
    -- Calculate shift duration in minutes
    shift_duration_minutes := EXTRACT(EPOCH FROM (shift_override_record.shift_end - shift_override_record.shift_start)) / 60;
    
    -- Get planned break from shift_overrides (break_end - break_start)
    IF shift_override_record.break_start IS NOT NULL AND shift_override_record.break_end IS NOT NULL THEN
      planned_break_minutes := EXTRACT(EPOCH FROM (shift_override_record.break_end - shift_override_record.break_start)) / 60;
    ELSE
      -- Default to 30 minutes if no break specified
      planned_break_minutes := 30;
    END IF;
    
    -- Planned hours = shift duration - planned break
    planned_hours_value := GREATEST(0, (shift_duration_minutes - planned_break_minutes)) / 60.0;
  END IF;
  
  -- 2. If no shift_override, check weekly_schedules
  IF planned_hours_value IS NULL THEN
    -- Get day of week (0=Sunday, 1=Monday, ... 6=Saturday) - PostgreSQL uses 0-6
    session_day_of_week := EXTRACT(DOW FROM session_record.date)::INTEGER;
    
    SELECT * INTO weekly_schedule_record
    FROM weekly_schedules
    WHERE agent_id = session_record.agent_id
      AND week_start <= session_record.date
      AND (work_days IS NULL OR session_day_of_week = ANY(work_days))
      AND day_off != session_day_of_week
    ORDER BY week_start DESC
    LIMIT 1;
    
    IF FOUND AND weekly_schedule_record.shift_start IS NOT NULL AND weekly_schedule_record.shift_end IS NOT NULL THEN
      -- Calculate shift duration in minutes
      shift_duration_minutes := EXTRACT(EPOCH FROM (weekly_schedule_record.shift_end - weekly_schedule_record.shift_start)) / 60;
      
      -- Get planned break: Priority is planned_large_break_duration, then break_end - break_start
      IF weekly_schedule_record.planned_large_break_duration IS NOT NULL THEN
        planned_break_minutes := weekly_schedule_record.planned_large_break_duration;
      ELSIF weekly_schedule_record.break_start IS NOT NULL AND weekly_schedule_record.break_end IS NOT NULL THEN
        planned_break_minutes := EXTRACT(EPOCH FROM (weekly_schedule_record.break_end - weekly_schedule_record.break_start)) / 60;
      ELSE
        -- Default to 30 minutes if no break specified
        planned_break_minutes := 30;
      END IF;
      
      -- Planned hours = shift duration - planned break
      planned_hours_value := GREATEST(0, (shift_duration_minutes - planned_break_minutes)) / 60.0;
    END IF;
  END IF;
  
  -- 3. Fallback to 8 hours if no schedule found
  IF planned_hours_value IS NULL THEN
    planned_hours_value := 8.0;
  END IF;
  
  -- Calculate delta (actual net hours - planned hours)
  delta_hours_calc := net_hours_calc - planned_hours_value;
  
  UPDATE work_sessions 
  SET 
    gross_hours = gross_minutes / 60.0,
    net_hours = net_hours_calc,
    productive_hours = productive_hours_calc,
    planned_hours = planned_hours_value,
    delta_hours = delta_hours_calc,
    updated_at = now()
  WHERE id = session_id;
END;
$$;

-- Recalculate all existing finished sessions to apply the fix
DO $$
DECLARE
  ws_record RECORD;
  recalc_count INTEGER := 0;
BEGIN
  FOR ws_record IN 
    SELECT id FROM work_sessions 
    WHERE end_time IS NOT NULL 
    AND status IN ('finished', 'logged_out')
  LOOP
    PERFORM public.calculate_work_hours(ws_record.id);
    recalc_count := recalc_count + 1;
  END LOOP;
  
  RAISE NOTICE 'Recalculated % work sessions', recalc_count;
END $$;

COMMENT ON FUNCTION public.calculate_work_hours(UUID) IS 'Calculates gross/net/delta hours for a work session. Planned hours = shift duration - planned break (from shift_overrides or weekly_schedules)';