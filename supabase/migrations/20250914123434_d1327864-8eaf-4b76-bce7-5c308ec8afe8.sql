-- Update the working hours notification function to show before/after values for vacation days
CREATE OR REPLACE FUNCTION public.create_working_hours_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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

    -- Build detailed message with before/after values
    IF plus_minus_changed AND vacation_changed THEN
      notification_message := format('Deine Arbeitszeiten wurden aktualisiert:

Plus-/Minusstunden:
• Vorher: %s Stunden
• Jetzt: %s Stunden

Urlaubstage:
• Vorher: %s Tage
• Jetzt: %s Tage', 
        OLD.plus_minus_hours, NEW.plus_minus_hours,
        OLD.remaining_vacation_days, NEW.remaining_vacation_days);
    ELSIF plus_minus_changed THEN
      notification_message := format('Deine Plus-/Minusstunden wurden aktualisiert:

• Vorher: %s Stunden
• Jetzt: %s Stunden', 
        OLD.plus_minus_hours, NEW.plus_minus_hours);
    ELSIF vacation_changed THEN
      notification_message := format('Deine Urlaubstage wurden aktualisiert:

• Vorher: %s Tage
• Jetzt: %s Tage', 
        OLD.remaining_vacation_days, NEW.remaining_vacation_days);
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
$function$;