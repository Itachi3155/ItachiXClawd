-- Fix search_path for security definer functions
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