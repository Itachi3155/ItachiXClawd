-- Drop existing BEFORE UPDATE trigger
DROP TRIGGER IF EXISTS update_work_session_hours ON public.work_sessions;

-- Create new AFTER UPDATE trigger function
CREATE OR REPLACE FUNCTION public.update_work_session_hours_after()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Calculate hours when end_time is set or changed
  IF NEW.end_time IS NOT NULL AND (OLD.end_time IS NULL OR NEW.end_time != OLD.end_time) THEN
    PERFORM public.calculate_work_hours(NEW.id);
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create AFTER UPDATE trigger for work hours calculation
CREATE TRIGGER update_work_session_hours_after
  AFTER UPDATE ON public.work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_work_session_hours_after();

-- Create separate BEFORE UPDATE trigger for updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_work_session_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_work_session_updated_at
  BEFORE UPDATE ON public.work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_work_session_updated_at();

COMMENT ON FUNCTION public.update_work_session_hours_after() IS 
'AFTER UPDATE trigger function that calculates work hours after all BEFORE triggers have completed. This prevents conflicts with sync_pause_fields_from_jsonb() trigger.';

COMMENT ON FUNCTION public.set_work_session_updated_at() IS 
'BEFORE UPDATE trigger function that sets updated_at timestamp for work_sessions.';
