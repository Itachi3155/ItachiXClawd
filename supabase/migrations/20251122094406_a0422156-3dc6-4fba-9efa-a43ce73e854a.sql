-- Add productive_hours column to work_sessions table
ALTER TABLE work_sessions 
ADD COLUMN productive_hours NUMERIC DEFAULT 0;

COMMENT ON COLUMN work_sessions.productive_hours IS 
  'Tatsächliche Produktivzeit: Bruttozeit - alle Pausen (klein + groß)';

-- Update calculate_work_hours function to calculate productive_hours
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
  
  -- Calculate gross time (start to end)
  gross_minutes := EXTRACT(EPOCH FROM (session_record.end_time - session_record.start_time)) / 60;
  
  -- Get pause times
  pause_small_minutes := COALESCE(session_record.pause_small_total_minutes, 0);
  pause_large_minutes := COALESCE(session_record.pause_large_total_minutes, 0);
  
  -- PRODUCTIVE HOURS = Gross - ALL pauses
  total_pause_minutes := pause_small_minutes + pause_large_minutes;
  productive_minutes := GREATEST(0, gross_minutes - total_pause_minutes);
  productive_hours_calc := productive_minutes / 60.0;
  
  -- NET HOURS = Gross - ONLY large pauses (paid time)
  net_minutes := GREATEST(0, gross_minutes - pause_large_minutes);
  net_hours_calc := net_minutes / 60.0;
  
  -- Planned hours & Delta
  planned_hours_value := COALESCE(session_record.planned_hours, 8.0);
  delta_hours_calc := net_hours_calc - planned_hours_value;
  
  -- Update work_sessions with all calculated values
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

-- Backfill productive_hours for all existing sessions
UPDATE work_sessions
SET productive_hours = GREATEST(0, 
  COALESCE(gross_hours, 0) - 
  ((COALESCE(pause_small_total_minutes, 0) + COALESCE(pause_large_total_minutes, 0)) / 60.0)
)
WHERE end_time IS NOT NULL;

-- Recalculate all work sessions to ensure consistency
DO $$
DECLARE
  ws_record RECORD;
BEGIN
  FOR ws_record IN SELECT id FROM work_sessions WHERE end_time IS NOT NULL
  LOOP
    PERFORM calculate_work_hours(ws_record.id);
  END LOOP;
END $$;