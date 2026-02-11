-- Update the sales notification function to show the correct category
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

  -- Create notification for sales entry with specific category
  PERFORM public.create_notification(
    NEW.agent_id,
    'sales_added',
    'Neue Verkaufsdaten eingetragen',
    format('Deine Verkaufsdaten für %s wurden von %s eingetragen: %s Anrufe, %s Sales, %s Stornos', 
           category_display, teamleader_name, NEW.calls, NEW.sales, NEW.cancellations),
    teamleader_name,
    'TEAMLEADER'
  );

  RETURN NEW;
END;
$function$;