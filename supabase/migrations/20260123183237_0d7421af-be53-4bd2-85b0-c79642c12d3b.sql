-- Fix authorization bypass in sick day functions
-- These SECURITY DEFINER functions previously allowed any authenticated user
-- to mark any agent as sick, bypassing RLS controls.

-- Fixed mark_agent_sick function with proper authorization checks
CREATE OR REPLACE FUNCTION public.mark_agent_sick(
  p_agent_id UUID,
  p_date DATE,
  p_reason TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  marked_by_id UUID;
  sick_day_id UUID;
BEGIN
  -- Get the current user's ID
  SELECT id INTO marked_by_id
  FROM public.users
  WHERE auth_user_id = auth.uid();
  
  IF marked_by_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: User not found';
  END IF;
  
  -- AUTHORIZATION CHECK: Verify caller has permission
  -- Check if caller is HR, WMF for agent's projects, or Teamleader for agent's projects
  IF NOT (
    public.is_hr() OR
    EXISTS (
      SELECT 1 FROM project_agents pa
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      WHERE pa.agent_id = p_agent_id AND pw.wmf_id = marked_by_id
    ) OR
    EXISTS (
      SELECT 1 FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      WHERE pa.agent_id = p_agent_id AND pt.teamleader_id = marked_by_id
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: You do not have permission to mark this agent as sick';
  END IF;
  
  -- Insert sick day record
  INSERT INTO public.sick_days (agent_id, date, marked_by, reason)
  VALUES (p_agent_id, p_date, marked_by_id, p_reason)
  ON CONFLICT (agent_id, date) 
  DO UPDATE SET 
    marked_by = marked_by_id,
    reason = p_reason,
    updated_at = now()
  RETURNING id INTO sick_day_id;
  
  RETURN sick_day_id;
END;
$$;

-- Fixed unmark_agent_sick function with proper authorization checks
CREATE OR REPLACE FUNCTION public.unmark_agent_sick(
  p_agent_id UUID,
  p_date DATE
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  caller_id UUID;
BEGIN
  -- Get the current user's ID
  SELECT id INTO caller_id
  FROM public.users
  WHERE auth_user_id = auth.uid();
  
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: User not found';
  END IF;
  
  -- AUTHORIZATION CHECK: Verify caller has permission
  IF NOT (
    public.is_hr() OR
    EXISTS (
      SELECT 1 FROM project_agents pa
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      WHERE pa.agent_id = p_agent_id AND pw.wmf_id = caller_id
    ) OR
    EXISTS (
      SELECT 1 FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      WHERE pa.agent_id = p_agent_id AND pt.teamleader_id = caller_id
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: You do not have permission to unmark this agent';
  END IF;
  
  DELETE FROM public.sick_days
  WHERE agent_id = p_agent_id AND date = p_date;
  
  RETURN FOUND;
END;
$$;

-- Add comments documenting the security controls
COMMENT ON FUNCTION public.mark_agent_sick(UUID, DATE, TEXT) IS 
'Marks an agent as sick for a specific date. Authorization: HR, WMF for agent projects, or Teamleader for agent projects.';

COMMENT ON FUNCTION public.unmark_agent_sick(UUID, DATE) IS 
'Removes sick day marking for an agent. Authorization: HR, WMF for agent projects, or Teamleader for agent projects.';