-- Update the notification function to show previous values for updates and improve formatting
CREATE OR REPLACE FUNCTION public.create_sales_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  teamleader_name TEXT;
  project_name TEXT;
  category_display TEXT;
  formatted_date TEXT;
  notification_message TEXT;
BEGIN
  -- Get teamleader name and project name
  SELECT u.name, p.name 
  INTO teamleader_name, project_name
  FROM public.users u
  JOIN public.projects p ON p.id = NEW.project_id
  WHERE u.id = NEW.teamleader_id;

  -- Set proper category display name
  CASE 
    WHEN NEW.category = 'freenet' THEN category_display := 'Freenet';
    WHEN NEW.category = 'klarmobil' THEN category_display := 'Klarmobil';
    ELSE category_display := NEW.category;
  END CASE;

  -- Format the date in German format
  formatted_date := to_char(NEW.date, 'DD.MM.YYYY');

  -- Build notification message based on operation type
  IF TG_OP = 'INSERT' THEN
    notification_message := format('Deine Verkaufsdaten für %s wurden von %s für den %s eingetragen:
    
• %s Anrufe
• %s Sales  
• %s Stornos', 
      category_display, teamleader_name, formatted_date, NEW.calls, NEW.sales, NEW.cancellations);
  ELSE
    -- For updates, show both old and new values
    notification_message := format('Deine Verkaufsdaten für %s wurden von %s für den %s aktualisiert:

Vorher:
• %s Anrufe
• %s Sales
• %s Stornos

Jetzt:
• %s Anrufe
• %s Sales
• %s Stornos', 
      category_display, teamleader_name, formatted_date, 
      OLD.calls, OLD.sales, OLD.cancellations,
      NEW.calls, NEW.sales, NEW.cancellations);
  END IF;

  -- Create notification for sales entry
  PERFORM public.create_notification(
    NEW.agent_id,
    'sales_added',
    CASE 
      WHEN TG_OP = 'INSERT' THEN 'Neue Verkaufsdaten eingetragen'
      ELSE 'Verkaufsdaten aktualisiert'
    END,
    notification_message,
    teamleader_name,
    'TEAMLEADER'
  );

  RETURN NEW;
END;
$function$;