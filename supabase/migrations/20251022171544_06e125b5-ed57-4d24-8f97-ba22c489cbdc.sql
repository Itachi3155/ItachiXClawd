-- Fix get_pause_history RPC function to correctly extract pause data from JSONB arrays
DROP FUNCTION IF EXISTS get_pause_history(UUID);

CREATE OR REPLACE FUNCTION get_pause_history(p_session_id UUID)
RETURNS TABLE (
  pause_type TEXT,
  pause_number INT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  duration_seconds INT,
  duration_display TEXT,
  is_active BOOLEAN
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_session RECORD;
  v_pause JSONB;
  v_counter INT;
BEGIN
  -- Get session data
  SELECT * INTO v_session 
  FROM work_sessions 
  WHERE id = p_session_id;
  
  IF NOT FOUND THEN
    RETURN;
  END IF;
  
  -- Process small pauses
  v_counter := 1;
  FOR v_pause IN SELECT * FROM jsonb_array_elements(COALESCE(v_session.small_pauses, '[]'::jsonb))
  LOOP
    pause_type := 'klein';
    pause_number := v_counter;
    start_time := (v_pause->>'start')::timestamptz;
    end_time := (v_pause->>'end')::timestamptz;
    
    -- Check if pause is active (no end time)
    is_active := (v_pause->>'end') IS NULL;
    
    IF is_active THEN
      duration_seconds := EXTRACT(EPOCH FROM (NOW() - start_time))::INT;
    ELSE
      duration_seconds := EXTRACT(EPOCH FROM (end_time - start_time))::INT;
    END IF;
    
    -- Format duration as HH:MM:SS
    duration_display := TO_CHAR(duration_seconds / 3600, 'FM00') || ':' ||
                       TO_CHAR((duration_seconds % 3600) / 60, 'FM00') || ':' ||
                       TO_CHAR(duration_seconds % 60, 'FM00');
    
    v_counter := v_counter + 1;
    RETURN NEXT;
  END LOOP;
  
  -- Process large pauses
  v_counter := 1;
  FOR v_pause IN SELECT * FROM jsonb_array_elements(COALESCE(v_session.large_pauses, '[]'::jsonb))
  LOOP
    pause_type := 'gross';
    pause_number := v_counter;
    start_time := (v_pause->>'start')::timestamptz;
    end_time := (v_pause->>'end')::timestamptz;
    
    -- Check if pause is active (no end time)
    is_active := (v_pause->>'end') IS NULL;
    
    IF is_active THEN
      duration_seconds := EXTRACT(EPOCH FROM (NOW() - start_time))::INT;
    ELSE
      duration_seconds := EXTRACT(EPOCH FROM (end_time - start_time))::INT;
    END IF;
    
    -- Format duration as HH:MM:SS
    duration_display := TO_CHAR(duration_seconds / 3600, 'FM00') || ':' ||
                       TO_CHAR((duration_seconds % 3600) / 60, 'FM00') || ':' ||
                       TO_CHAR(duration_seconds % 60, 'FM00');
    
    v_counter := v_counter + 1;
    RETURN NEXT;
  END LOOP;
  
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION get_pause_history(UUID) TO authenticated;