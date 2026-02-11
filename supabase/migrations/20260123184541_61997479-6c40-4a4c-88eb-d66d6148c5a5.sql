-- Fix authorization bypass in work session audit functions
-- These SECURITY DEFINER functions previously allowed any authenticated user
-- to call them with arbitrary parameters, bypassing RLS controls.

-- Fixed update_work_session_with_audit function with proper authorization checks
CREATE OR REPLACE FUNCTION public.update_work_session_with_audit(
  p_session_id UUID,
  p_teamleader_id UUID,
  p_start_time TIMESTAMPTZ DEFAULT NULL,
  p_end_time TIMESTAMPTZ DEFAULT NULL,
  p_pause_small_total_minutes INT DEFAULT NULL,
  p_pause_large_total_minutes INT DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  caller_user_id UUID;
  session_agent_id UUID;
  session_project_id UUID;
  old_record RECORD;
  new_values JSONB;
BEGIN
  -- Get caller's user ID from auth context
  SELECT id INTO caller_user_id
  FROM users
  WHERE auth_user_id = auth.uid();
  
  IF caller_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: User not found';
  END IF;
  
  -- CRITICAL: Verify p_teamleader_id matches the authenticated caller
  IF caller_user_id != p_teamleader_id THEN
    RAISE EXCEPTION 'Unauthorized: teamleader_id does not match authenticated user';
  END IF;
  
  -- Get session details including project
  SELECT ws.agent_id, pa.project_id INTO session_agent_id, session_project_id
  FROM work_sessions ws
  LEFT JOIN project_agents pa ON ws.agent_id = pa.agent_id
  WHERE ws.id = p_session_id;
  
  IF session_agent_id IS NULL THEN
    RAISE EXCEPTION 'Session not found';
  END IF;
  
  -- AUTHORIZATION CHECK: Verify caller has permission for this project
  IF NOT (
    is_hr() OR
    EXISTS (
      SELECT 1 FROM project_teamleaders pt
      WHERE pt.project_id = session_project_id AND pt.teamleader_id = caller_user_id
    ) OR
    EXISTS (
      SELECT 1 FROM project_wmf pw
      WHERE pw.project_id = session_project_id AND pw.wmf_id = caller_user_id
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: You do not have permission to modify this work session';
  END IF;
  
  -- Get old values for audit
  SELECT * INTO old_record FROM work_sessions WHERE id = p_session_id;
  
  -- Update the session
  UPDATE work_sessions
  SET
    start_time = COALESCE(p_start_time, start_time),
    end_time = COALESCE(p_end_time, end_time),
    pause_small_total_minutes = COALESCE(p_pause_small_total_minutes, pause_small_total_minutes),
    pause_large_total_minutes = COALESCE(p_pause_large_total_minutes, pause_large_total_minutes),
    updated_at = now()
  WHERE id = p_session_id;
  
  -- Build new values for audit
  new_values := jsonb_build_object(
    'start_time', COALESCE(p_start_time, old_record.start_time),
    'end_time', COALESCE(p_end_time, old_record.end_time),
    'pause_small_total_minutes', COALESCE(p_pause_small_total_minutes, old_record.pause_small_total_minutes),
    'pause_large_total_minutes', COALESCE(p_pause_large_total_minutes, old_record.pause_large_total_minutes),
    'reason', p_reason
  );
  
  -- Insert audit record
  INSERT INTO work_corrections (
    session_id,
    teamleader_id,
    old_values,
    new_values,
    action_type
  ) VALUES (
    p_session_id,
    p_teamleader_id,
    to_jsonb(old_record),
    new_values,
    'update'
  );
  
  RETURN TRUE;
END;
$$;

-- Fixed delete_work_session_with_audit function with proper authorization checks
CREATE OR REPLACE FUNCTION public.delete_work_session_with_audit(
  p_session_id UUID,
  p_teamleader_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  caller_user_id UUID;
  session_agent_id UUID;
  session_project_id UUID;
  old_record RECORD;
BEGIN
  -- Get caller's user ID from auth context
  SELECT id INTO caller_user_id
  FROM users
  WHERE auth_user_id = auth.uid();
  
  IF caller_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: User not found';
  END IF;
  
  -- CRITICAL: Verify p_teamleader_id matches the authenticated caller
  IF caller_user_id != p_teamleader_id THEN
    RAISE EXCEPTION 'Unauthorized: teamleader_id does not match authenticated user';
  END IF;
  
  -- Get session details including project
  SELECT ws.agent_id, pa.project_id INTO session_agent_id, session_project_id
  FROM work_sessions ws
  LEFT JOIN project_agents pa ON ws.agent_id = pa.agent_id
  WHERE ws.id = p_session_id;
  
  IF session_agent_id IS NULL THEN
    RAISE EXCEPTION 'Session not found';
  END IF;
  
  -- AUTHORIZATION CHECK: Verify caller has permission for this project
  IF NOT (
    is_hr() OR
    EXISTS (
      SELECT 1 FROM project_teamleaders pt
      WHERE pt.project_id = session_project_id AND pt.teamleader_id = caller_user_id
    ) OR
    EXISTS (
      SELECT 1 FROM project_wmf pw
      WHERE pw.project_id = session_project_id AND pw.wmf_id = caller_user_id
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: You do not have permission to delete this work session';
  END IF;
  
  -- Get old values for audit
  SELECT * INTO old_record FROM work_sessions WHERE id = p_session_id;
  
  -- Insert audit record before deletion
  INSERT INTO work_corrections (
    session_id,
    teamleader_id,
    old_values,
    new_values,
    action_type
  ) VALUES (
    p_session_id,
    p_teamleader_id,
    to_jsonb(old_record),
    jsonb_build_object('reason', p_reason, 'deleted_at', now()),
    'delete'
  );
  
  -- Delete the session
  DELETE FROM work_sessions WHERE id = p_session_id;
  
  RETURN TRUE;
END;
$$;

-- Fixed log_work_correction function with proper authorization checks
CREATE OR REPLACE FUNCTION public.log_work_correction(
  p_session_id UUID,
  p_teamleader_id UUID,
  p_old_values JSONB,
  p_new_values JSONB,
  p_action_type TEXT DEFAULT 'update'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  caller_user_id UUID;
  session_agent_id UUID;
  session_project_id UUID;
  correction_id UUID;
BEGIN
  -- Get caller's user ID from auth context
  SELECT id INTO caller_user_id
  FROM users
  WHERE auth_user_id = auth.uid();
  
  IF caller_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: User not found';
  END IF;
  
  -- CRITICAL: Verify p_teamleader_id matches the authenticated caller
  IF caller_user_id != p_teamleader_id THEN
    RAISE EXCEPTION 'Unauthorized: teamleader_id does not match authenticated user';
  END IF;
  
  -- Get session details including project
  SELECT ws.agent_id, pa.project_id INTO session_agent_id, session_project_id
  FROM work_sessions ws
  LEFT JOIN project_agents pa ON ws.agent_id = pa.agent_id
  WHERE ws.id = p_session_id;
  
  IF session_agent_id IS NULL THEN
    RAISE EXCEPTION 'Session not found';
  END IF;
  
  -- AUTHORIZATION CHECK: Verify caller has permission for this project
  IF NOT (
    is_hr() OR
    EXISTS (
      SELECT 1 FROM project_teamleaders pt
      WHERE pt.project_id = session_project_id AND pt.teamleader_id = caller_user_id
    ) OR
    EXISTS (
      SELECT 1 FROM project_wmf pw
      WHERE pw.project_id = session_project_id AND pw.wmf_id = caller_user_id
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: You do not have permission to log corrections for this session';
  END IF;
  
  -- Insert audit record
  INSERT INTO work_corrections (
    session_id,
    teamleader_id,
    old_values,
    new_values,
    action_type
  ) VALUES (
    p_session_id,
    p_teamleader_id,
    p_old_values,
    p_new_values,
    p_action_type
  )
  RETURNING id INTO correction_id;
  
  RETURN correction_id;
END;
$$;

-- Add documentation comments
COMMENT ON FUNCTION public.update_work_session_with_audit(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, INT, INT, TEXT) IS 
'Updates a work session with audit logging. Authorization: HR, Teamleader for session project, or WMF for session project. The p_teamleader_id must match the authenticated caller.';

COMMENT ON FUNCTION public.delete_work_session_with_audit(UUID, UUID, TEXT) IS 
'Deletes a work session with audit logging. Authorization: HR, Teamleader for session project, or WMF for session project. The p_teamleader_id must match the authenticated caller.';

COMMENT ON FUNCTION public.log_work_correction(UUID, UUID, JSONB, JSONB, TEXT) IS 
'Logs a work correction audit entry. Authorization: HR, Teamleader for session project, or WMF for session project. The p_teamleader_id must match the authenticated caller.';