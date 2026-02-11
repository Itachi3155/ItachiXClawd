-- Fix: Remove updated_at = now() from calculate_work_hours() function
-- The set_work_session_updated_at BEFORE UPDATE trigger already handles this
CREATE OR REPLACE FUNCTION public.calculate_work_hours(session_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  session_record RECORD;
  gross_minutes NUMERIC;
  pause_small_minutes NUMERIC;
  pause_large_minutes NUMERIC;
  net_minutes NUMERIC;
  net_hours_calc NUMERIC;
  planned_hours_value NUMERIC;
  delta_hours_calc NUMERIC;
BEGIN
  SELECT * INTO session_record FROM work_sessions WHERE id = session_id;
  
  IF session_record.start_time IS NULL OR session_record.end_time IS NULL THEN
    RETURN;
  END IF;
  
  -- Calculate gross hours (total time from start to end)
  gross_minutes := EXTRACT(EPOCH FROM (session_record.end_time - session_record.start_time)) / 60;
  
  -- Calculate small pause duration (max 30 minutes, paid)
  pause_small_minutes := 0;
  IF session_record.pause_small_start IS NOT NULL AND session_record.pause_small_end IS NOT NULL THEN
    pause_small_minutes := LEAST(30, EXTRACT(EPOCH FROM (session_record.pause_small_end - session_record.pause_small_start)) / 60);
  END IF;
  
  -- Calculate large pause duration (30 minutes, unpaid)
  pause_large_minutes := 0;
  IF session_record.pause_large_start IS NOT NULL AND session_record.pause_large_end IS NOT NULL THEN
    pause_large_minutes := 30; -- Fixed 30 minutes
  END IF;
  
  -- Net hours = gross hours - large pause (small pause is paid)
  net_minutes := gross_minutes - pause_large_minutes;
  net_hours_calc := net_minutes / 60.0;
  
  -- Get planned hours for this date and agent
  SELECT planned_hours INTO planned_hours_value
  FROM work_plans 
  WHERE agent_id = session_record.agent_id 
  AND date = session_record.date;
  
  -- If no plan exists, set planned hours to 8.0 (default workday)
  planned_hours_value := COALESCE(planned_hours_value, 8.0);
  
  -- Calculate delta (actual - planned)
  delta_hours_calc := net_hours_calc - planned_hours_value;
  
  -- Update work_sessions WITHOUT setting updated_at
  -- The set_work_session_updated_at BEFORE UPDATE trigger will handle updated_at automatically
  UPDATE work_sessions 
  SET 
    gross_hours = gross_minutes / 60.0,
    net_hours = net_hours_calc,
    planned_hours = planned_hours_value,
    delta_hours = delta_hours_calc
  WHERE id = session_id;
END;
$$;

COMMENT ON FUNCTION public.calculate_work_hours(UUID) IS 
'Calculates gross_hours, net_hours, planned_hours, and delta_hours for a work session. Does NOT set updated_at as the set_work_session_updated_at trigger handles this automatically.';