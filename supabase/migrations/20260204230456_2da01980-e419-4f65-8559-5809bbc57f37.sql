-- Fix the create_vacation_notification function to use wmf_feedback instead of hr_feedback
CREATE OR REPLACE FUNCTION public.create_vacation_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      
      -- Add feedback if provided (using wmf_feedback instead of hr_feedback)
      IF NEW.wmf_feedback IS NOT NULL THEN
        notification_message := notification_message || ' Grund: ' || NEW.wmf_feedback;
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
$function$;