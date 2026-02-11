-- Update the trigger to also fire on UPDATE operations
DROP TRIGGER IF EXISTS trigger_create_sales_notification ON public.sales;

-- Create the trigger to call the notification function on both sales insert AND update
CREATE TRIGGER trigger_create_sales_notification
    AFTER INSERT OR UPDATE ON public.sales
    FOR EACH ROW
    EXECUTE FUNCTION public.create_sales_notification();

-- Update the notification function to handle both INSERT and UPDATE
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
  action_text TEXT;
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

  -- Determine if this is an insert or update
  IF TG_OP = 'INSERT' THEN
    action_text := 'eingetragen';
  ELSE
    action_text := 'aktualisiert';
  END IF;

  -- Create notification for sales entry with specific category and date
  PERFORM public.create_notification(
    NEW.agent_id,
    'sales_added',
    CASE 
      WHEN TG_OP = 'INSERT' THEN 'Neue Verkaufsdaten eingetragen'
      ELSE 'Verkaufsdaten aktualisiert'
    END,
    format('Deine Verkaufsdaten für %s wurden von %s für den %s %s: %s Anrufe, %s Sales, %s Stornos', 
           category_display, teamleader_name, formatted_date, action_text, NEW.calls, NEW.sales, NEW.cancellations),
    teamleader_name,
    'TEAMLEADER'
  );

  RETURN NEW;
END;
$function$;