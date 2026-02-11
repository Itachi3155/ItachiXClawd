-- Create notifications table for tracking changes to agent data
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL,
  type TEXT NOT NULL, -- 'sales_added', 'vacation_approved', 'vacation_rejected', 'schedule_updated', 'working_hours_updated'
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_by_name TEXT NOT NULL, -- Name of the person who made the change (HR or Teamleader name)
  created_by_role TEXT NOT NULL, -- 'HR' or 'TEAMLEADER'
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Create policies for notifications
CREATE POLICY "Agents can view their own notifications" 
ON public.notifications 
FOR SELECT 
USING (agent_id IN (
  SELECT id FROM public.users WHERE auth_user_id = auth.uid()
));

CREATE POLICY "Agents can update their own notifications" 
ON public.notifications 
FOR UPDATE 
USING (agent_id IN (
  SELECT id FROM public.users WHERE auth_user_id = auth.uid()
));

CREATE POLICY "HR can create notifications for all agents" 
ON public.notifications 
FOR INSERT 
WITH CHECK (is_hr());

CREATE POLICY "Teamleaders can create notifications for their agents" 
ON public.notifications 
FOR INSERT 
WITH CHECK (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

-- Create trigger for updated_at
CREATE TRIGGER update_notifications_updated_at
BEFORE UPDATE ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to create notification
CREATE OR REPLACE FUNCTION public.create_notification(
  p_agent_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_created_by_name TEXT,
  p_created_by_role TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  notification_id UUID;
BEGIN
  INSERT INTO public.notifications (
    agent_id,
    type,
    title,
    message,
    created_by_name,
    created_by_role
  ) VALUES (
    p_agent_id,
    p_type,
    p_title,
    p_message,
    p_created_by_name,
    p_created_by_role
  ) RETURNING id INTO notification_id;
  
  RETURN notification_id;
END;
$$;

-- Create trigger function to automatically create notifications for sales
CREATE OR REPLACE FUNCTION public.create_sales_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  teamleader_name TEXT;
  project_name TEXT;
BEGIN
  -- Get teamleader name and project name
  SELECT u.name, p.name 
  INTO teamleader_name, project_name
  FROM public.users u
  JOIN public.projects p ON p.id = NEW.project_id
  WHERE u.id = NEW.teamleader_id;

  -- Create notification for sales entry
  PERFORM public.create_notification(
    NEW.agent_id,
    'sales_added',
    'Neue Verkaufsdaten eingetragen',
    format('Deine Verkaufsdaten für %s wurden von %s eingetragen: %s Anrufe, %s Sales, %s Stornos', 
           project_name, teamleader_name, NEW.calls, NEW.sales, NEW.cancellations),
    teamleader_name,
    'TEAMLEADER'
  );

  RETURN NEW;
END;
$$;

-- Create trigger for sales notifications
CREATE TRIGGER create_sales_notification_trigger
AFTER INSERT ON public.sales
FOR EACH ROW
EXECUTE FUNCTION public.create_sales_notification();

-- Create trigger function for vacation status changes
CREATE OR REPLACE FUNCTION public.create_vacation_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  notification_type TEXT;
  notification_title TEXT;
  notification_message TEXT;
BEGIN
  -- Only create notification if status changed to approved or rejected
  IF NEW.status != OLD.status AND NEW.status IN ('approved', 'rejected') THEN
    
    IF NEW.status = 'approved' THEN
      notification_type := 'vacation_approved';
      notification_title := 'Urlaubsantrag genehmigt';
      notification_message := format('Dein Urlaubsantrag vom %s bis %s wurde genehmigt.', 
                                    NEW.start_date, NEW.end_date);
    ELSE
      notification_type := 'vacation_rejected';
      notification_title := 'Urlaubsantrag abgelehnt';
      notification_message := format('Dein Urlaubsantrag vom %s bis %s wurde abgelehnt.', 
                                    NEW.start_date, NEW.end_date);
      
      -- Add feedback if provided
      IF NEW.hr_feedback IS NOT NULL THEN
        notification_message := notification_message || ' Grund: ' || NEW.hr_feedback;
      END IF;
    END IF;

    PERFORM public.create_notification(
      NEW.agent_id,
      notification_type,
      notification_title,
      notification_message,
      'HR',
      'HR'
    );
  END IF;

  RETURN NEW;
END;
$$;

-- Create trigger for vacation notifications
CREATE TRIGGER create_vacation_notification_trigger
AFTER UPDATE ON public.vacations
FOR EACH ROW
EXECUTE FUNCTION public.create_vacation_notification();

-- Create trigger function for working hours updates
CREATE OR REPLACE FUNCTION public.create_working_hours_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updater_name TEXT;
  updater_role TEXT;
  plus_minus_changed BOOLEAN := FALSE;
  vacation_changed BOOLEAN := FALSE;
  notification_message TEXT := '';
BEGIN
  -- Check what changed
  IF OLD.plus_minus_hours != NEW.plus_minus_hours THEN
    plus_minus_changed := TRUE;
  END IF;
  
  IF OLD.remaining_vacation_days != NEW.remaining_vacation_days THEN
    vacation_changed := TRUE;
  END IF;

  -- Only create notification if something actually changed
  IF plus_minus_changed OR vacation_changed THEN
    
    -- Get updater info
    IF NEW.updated_by IS NOT NULL THEN
      SELECT u.name, CASE WHEN u.role = 'HR' THEN 'HR' ELSE 'TEAMLEADER' END
      INTO updater_name, updater_role
      FROM public.users u
      WHERE u.id = NEW.updated_by;
    ELSE
      updater_name := 'System';
      updater_role := 'SYSTEM';
    END IF;

    -- Build message
    IF plus_minus_changed AND vacation_changed THEN
      notification_message := format('Deine Plus-/Minusstunden wurden auf %s geändert und deine Urlaubstage auf %s.', 
                                    NEW.plus_minus_hours, NEW.remaining_vacation_days);
    ELSIF plus_minus_changed THEN
      notification_message := format('Deine Plus-/Minusstunden wurden auf %s geändert.', NEW.plus_minus_hours);
    ELSIF vacation_changed THEN
      notification_message := format('Deine Urlaubstage wurden auf %s geändert.', NEW.remaining_vacation_days);
    END IF;

    PERFORM public.create_notification(
      NEW.agent_id,
      'working_hours_updated',
      'Arbeitszeiten aktualisiert',
      notification_message,
      updater_name,
      updater_role
    );
  END IF;

  RETURN NEW;
END;
$$;

-- Create trigger for working hours notifications
CREATE TRIGGER create_working_hours_notification_trigger
AFTER UPDATE ON public.working_hours
FOR EACH ROW
EXECUTE FUNCTION public.create_working_hours_notification();