-- Add project_id to vacations table
ALTER TABLE public.vacations 
ADD COLUMN project_id UUID REFERENCES public.projects(id);

-- Update existing vacations to set project_id based on agent's project assignment
UPDATE public.vacations v
SET project_id = (
  SELECT pa.project_id 
  FROM public.project_agents pa 
  WHERE pa.agent_id = v.agent_id 
  LIMIT 1
);

-- Make project_id NOT NULL after data migration
ALTER TABLE public.vacations 
ALTER COLUMN project_id SET NOT NULL;

-- Rename hr_feedback to wmf_feedback
ALTER TABLE public.vacations 
RENAME COLUMN hr_feedback TO wmf_feedback;

-- Drop old RLS policies
DROP POLICY IF EXISTS "Agents can delete their own vacations" ON public.vacations;
DROP POLICY IF EXISTS "Agents can manage their own vacations" ON public.vacations;
DROP POLICY IF EXISTS "HR can delete all vacations" ON public.vacations;
DROP POLICY IF EXISTS "HR can manage all vacations" ON public.vacations;
DROP POLICY IF EXISTS "Teamleaders can view their agents' vacations" ON public.vacations;

-- New RLS policies for WMF-based vacation management
CREATE POLICY "Agents can view their own vacations"
ON public.vacations FOR SELECT
USING (agent_id IN (
  SELECT id FROM public.users WHERE auth_user_id = auth.uid()
));

CREATE POLICY "Agents can create vacation requests"
ON public.vacations FOR INSERT
WITH CHECK (agent_id IN (
  SELECT id FROM public.users WHERE auth_user_id = auth.uid()
));

CREATE POLICY "Agents can delete pending vacation requests"
ON public.vacations FOR DELETE
USING (
  agent_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid())
  AND status = 'requested'
);

CREATE POLICY "WMF can manage vacations for their projects"
ON public.vacations FOR ALL
USING (is_wmf_for_project(project_id));

CREATE POLICY "HR can view all vacations"
ON public.vacations FOR SELECT
USING (is_hr());

CREATE POLICY "Teamleaders can view their project vacations"
ON public.vacations FOR SELECT
USING (is_teamleader_for_project(project_id));

-- Create notification trigger for HR when vacation status changes
CREATE OR REPLACE FUNCTION public.notify_hr_vacation_decision()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wmf_name TEXT;
  agent_name TEXT;
  project_name TEXT;
  hr_users RECORD;
BEGIN
  -- Only notify if status changed to approved or rejected
  IF NEW.status != OLD.status AND NEW.status IN ('approved', 'rejected') THEN
    
    -- Get WMF, agent, and project names
    SELECT u.name INTO wmf_name
    FROM public.users u
    JOIN public.project_wmf pw ON pw.wmf_id = u.id
    WHERE pw.project_id = NEW.project_id
    LIMIT 1;
    
    SELECT name INTO agent_name
    FROM public.users
    WHERE id = NEW.agent_id;
    
    SELECT name INTO project_name
    FROM public.projects
    WHERE id = NEW.project_id;
    
    -- Notify all HR users
    FOR hr_users IN 
      SELECT id FROM public.users WHERE role = 'HR'
    LOOP
      PERFORM public.create_notification(
        hr_users.id,
        'vacation_decision',
        CASE 
          WHEN NEW.status = 'approved' THEN 'Urlaubsantrag genehmigt'
          ELSE 'Urlaubsantrag abgelehnt'
        END,
        format('WMF %s hat den Urlaubsantrag von %s (%s) vom %s bis %s %s.',
          wmf_name,
          agent_name,
          project_name,
          NEW.start_date,
          NEW.end_date,
          CASE WHEN NEW.status = 'approved' THEN 'genehmigt' ELSE 'abgelehnt' END
        ) || CASE 
          WHEN NEW.wmf_feedback IS NOT NULL THEN ' Begründung: ' || NEW.wmf_feedback
          ELSE ''
        END,
        wmf_name,
        'WMF'
      );
    END LOOP;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS notify_hr_on_vacation_decision ON public.vacations;
CREATE TRIGGER notify_hr_on_vacation_decision
AFTER UPDATE ON public.vacations
FOR EACH ROW
EXECUTE FUNCTION public.notify_hr_vacation_decision();