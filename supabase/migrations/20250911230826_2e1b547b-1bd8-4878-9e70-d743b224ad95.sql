-- Function to auto-set created_by on projects
CREATE OR REPLACE FUNCTION public.set_project_created_by()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Set created_by to current user's app-specific id
  NEW.created_by := public.get_current_user_id();
  RETURN NEW;
END;
$$;

-- Trigger to apply the function before insert on projects
DROP TRIGGER IF EXISTS trg_set_project_created_by ON public.projects;
CREATE TRIGGER trg_set_project_created_by
BEFORE INSERT ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.set_project_created_by();