-- Recalculate all work sessions that have end_time but missing calculated hours
-- This directly calls calculate_work_hours() for each affected session
DO $$
DECLARE
  session_record RECORD;
  sessions_updated INTEGER := 0;
BEGIN
  -- Loop through all sessions that need recalculation
  FOR session_record IN 
    SELECT id 
    FROM work_sessions 
    WHERE end_time IS NOT NULL 
      AND (gross_hours = 0 OR gross_hours IS NULL OR net_hours = 0 OR net_hours IS NULL)
    ORDER BY date
  LOOP
    -- Call the calculation function directly for this session
    PERFORM public.calculate_work_hours(session_record.id);
    sessions_updated := sessions_updated + 1;
  END LOOP;
  
  RAISE NOTICE 'Successfully recalculated % work sessions', sessions_updated;
END $$;