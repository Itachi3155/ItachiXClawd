-- Create work_corrections table for audit logging
CREATE TABLE public.work_corrections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL,
  teamleader_id UUID NOT NULL,
  old_values JSONB NOT NULL,
  new_values JSONB NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('update', 'delete')),
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.work_corrections ENABLE ROW LEVEL SECURITY;

-- RLS Policies for work_corrections
CREATE POLICY "HR can view all work corrections" 
ON public.work_corrections 
FOR SELECT 
USING (is_hr());

CREATE POLICY "Teamleaders can view corrections for their projects" 
ON public.work_corrections 
FOR SELECT 
USING (teamleader_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

CREATE POLICY "System can insert corrections" 
ON public.work_corrections 
FOR INSERT 
WITH CHECK (true);

-- Function to log work session corrections
CREATE OR REPLACE FUNCTION public.log_work_correction(
  p_session_id UUID,
  p_teamleader_id UUID,
  p_old_values JSONB,
  p_new_values JSONB,
  p_action_type TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  correction_id UUID;
BEGIN
  INSERT INTO public.work_corrections (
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
  ) RETURNING id INTO correction_id;
  
  RETURN correction_id;
END;
$$;

-- Function to update work session with audit trail
CREATE OR REPLACE FUNCTION public.update_work_session_with_audit(
  p_session_id UUID,
  p_teamleader_id UUID,
  p_start_time TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_end_time TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_small_start TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_small_end TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_large_start TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_large_end TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_status TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_record RECORD;
  new_values JSONB;
  old_values JSONB;
BEGIN
  -- Get current values
  SELECT * INTO old_record FROM work_sessions WHERE id = p_session_id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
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
  
  -- Recalculate hours
  PERFORM public.calculate_work_hours(p_session_id);
  
  RETURN TRUE;
END;
$$;

-- Function to delete work session with audit trail
CREATE OR REPLACE FUNCTION public.delete_work_session_with_audit(
  p_session_id UUID,
  p_teamleader_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_record RECORD;
  old_values JSONB;
BEGIN
  -- Get current values
  SELECT * INTO old_record FROM work_sessions WHERE id = p_session_id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  -- Store old values
  old_values := to_jsonb(old_record);
  
  -- Log the deletion
  PERFORM public.log_work_correction(
    p_session_id,
    p_teamleader_id,
    old_values,
    '{}'::jsonb,
    'delete'
  );
  
  -- Delete the session
  DELETE FROM work_sessions WHERE id = p_session_id;
  
  RETURN TRUE;
END;
$$;