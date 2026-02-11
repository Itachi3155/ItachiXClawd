-- Erweitere update_work_session_with_audit um Agent-Benachrichtigungen
CREATE OR REPLACE FUNCTION public.update_work_session_with_audit(
  p_session_id uuid,
  p_teamleader_id uuid,
  p_start_time timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_end_time timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_pause_small_start timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_pause_small_end timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_pause_large_start timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_pause_large_end timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_status text DEFAULT NULL::text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  old_record RECORD;
  new_values JSONB;
  old_values JSONB;
  modifier_name TEXT;
  modifier_role TEXT;
BEGIN
  -- Get current values
  SELECT * INTO old_record FROM work_sessions WHERE id = p_session_id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  -- Get modifier info
  SELECT name, role::TEXT INTO modifier_name, modifier_role
  FROM users
  WHERE id = p_teamleader_id;
  
  -- Store old values
  old_values := to_jsonb(old_record);
  
  -- Update the session
  UPDATE work_sessions 
  SET 
    start_time = COALESCE(p_start_time, start_time),
    end_time = COALESCE(p_end_time, end_time),
    pause_small_start = COALESCE(p_pause_small_start, pause_small_start),
    pause_small_end = COALESCE(p_pause_small_end, pause_small_end),
    pause_large_start = COALESCE(p_pause_large_start, pause_large_start),
    pause_large_end = COALESCE(p_pause_large_end, pause_large_end),
    status = COALESCE(p_status, status),
    updated_at = now()
  WHERE id = p_session_id;
  
  -- Get new values
  SELECT to_jsonb(work_sessions.*) INTO new_values 
  FROM work_sessions 
  WHERE id = p_session_id;
  
  -- Log the correction
  PERFORM public.log_work_correction(
    p_session_id,
    p_teamleader_id,
    old_values,
    new_values,
    'update'
  );
  
  -- Create notification for agent
  INSERT INTO notifications (
    agent_id,
    title,
    message,
    type,
    created_by_name,
    created_by_role
  ) VALUES (
    old_record.agent_id,
    'Zeiterfassung geändert',
    format('Deine Arbeitszeit vom %s wurde von %s angepasst.', 
      to_char(old_record.date, 'DD.MM.YYYY'),
      modifier_name
    ),
    'work_session_edit',
    modifier_name,
    modifier_role
  );
  
  -- Recalculate hours
  PERFORM public.calculate_work_hours(p_session_id);
  
  RETURN TRUE;
END;
$function$;