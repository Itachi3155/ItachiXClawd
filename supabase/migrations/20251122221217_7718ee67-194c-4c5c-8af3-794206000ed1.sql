-- Update calculate_work_hours function to implement Option A:
-- Net Hours = Produktivzeit + MIN(kleine Pausen, 30min)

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
  total_pause_minutes NUMERIC;
  productive_minutes NUMERIC;
  net_minutes NUMERIC;
  net_hours_calc NUMERIC;
  productive_hours_calc NUMERIC;
  planned_hours_value NUMERIC;
  delta_hours_calc NUMERIC;
  paid_small_pause_minutes NUMERIC;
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
  
  -- Cap small pauses at 30 minutes for payment calculation
  paid_small_pause_minutes := LEAST(pause_small_minutes, 30);
  
  -- Productive hours = gross hours - ALL pauses (small + large)
  total_pause_minutes := pause_small_minutes + pause_large_minutes;
  productive_minutes := GREATEST(0, gross_minutes - total_pause_minutes);
  productive_hours_calc := productive_minutes / 60.0;
  
  -- Option A: Net hours = Produktivzeit + MIN(kleine Pausen, 30min)
  net_minutes := productive_minutes + paid_small_pause_minutes;
  net_hours_calc := net_minutes / 60.0;
  
  -- Get planned hours from work_plans table
  SELECT wp.planned_hours INTO planned_hours_value
  FROM work_plans wp
  WHERE wp.agent_id = session_record.agent_id 
    AND wp.date = session_record.date
  LIMIT 1;
  
  -- Fallback: If no work plan exists, use shift-based calculation
  IF planned_hours_value IS NULL THEN
    SELECT 
      CASE 
        WHEN so.shift_type IS NOT NULL THEN 
          CASE 
            WHEN so.shift_type = 'frueh' THEN 8.5
            WHEN so.shift_type = 'mittel' THEN 8.5
            WHEN so.shift_type = 'spaet' THEN 8.5
            WHEN so.shift_type = 'teilzeit' THEN 6.0
            ELSE EXTRACT(EPOCH FROM (so.shift_end::TIME - so.shift_start::TIME)) / 3600.0
          END
        WHEN ws.shift_type IS NOT NULL THEN
          CASE 
            WHEN ws.shift_type = 'frueh' THEN 8.5
            WHEN ws.shift_type = 'mittel' THEN 8.5
            WHEN ws.shift_type = 'spaet' THEN 8.5
            WHEN ws.shift_type = 'teilzeit' THEN 6.0
            ELSE COALESCE(EXTRACT(EPOCH FROM (ws.shift_end::TIME - ws.shift_start::TIME)) / 3600.0, 8.0)
          END
        ELSE 8.0
      END INTO planned_hours_value
    FROM weekly_schedules ws
    LEFT JOIN shift_overrides so ON so.agent_id = ws.agent_id AND so.date = session_record.date
    WHERE ws.agent_id = session_record.agent_id
      AND session_record.date >= ws.week_start
      AND session_record.date < ws.week_start + INTERVAL '7 days'
    LIMIT 1;
  END IF;
  
  planned_hours_value := COALESCE(planned_hours_value, 8.0);
  
  -- Calculate delta (actual - planned)
  delta_hours_calc := net_hours_calc - planned_hours_value;
  
  UPDATE work_sessions 
  SET 
    gross_hours = ROUND((gross_minutes / 60.0)::numeric, 2),
    net_hours = ROUND(net_hours_calc::numeric, 2),
    productive_hours = ROUND(productive_hours_calc::numeric, 2),
    planned_hours = ROUND(planned_hours_value::numeric, 2),
    delta_hours = ROUND(delta_hours_calc::numeric, 2),
    updated_at = now()
  WHERE id = session_id;
END;
$$;

-- Recalculate all existing sessions to apply new Net Hours formula
DO $$
DECLARE
  session_id_to_recalc UUID;
  recalc_count INTEGER := 0;
BEGIN
  FOR session_id_to_recalc IN 
    SELECT id 
    FROM work_sessions 
    WHERE start_time IS NOT NULL 
      AND end_time IS NOT NULL
    ORDER BY date DESC
  LOOP
    PERFORM calculate_work_hours(session_id_to_recalc);
    recalc_count := recalc_count + 1;
  END LOOP;
  
  RAISE NOTICE 'Recalculated % work sessions with new Net Hours formula (Option A)', recalc_count;
END $$;