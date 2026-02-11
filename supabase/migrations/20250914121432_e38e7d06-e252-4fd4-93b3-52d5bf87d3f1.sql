-- Add DELETE policy for notifications so agents can permanently delete their own notifications
CREATE POLICY "Agents can delete their own notifications" 
ON public.notifications 
FOR DELETE 
USING (agent_id IN (
  SELECT users.id
  FROM users
  WHERE users.auth_user_id = auth.uid()
));

-- Update sales notification function to include date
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

  -- Create notification for sales entry with specific category and date
  PERFORM public.create_notification(
    NEW.agent_id,
    'sales_added',
    'Neue Verkaufsdaten eingetragen',
    format('Deine Verkaufsdaten für %s wurden von %s für den %s eingetragen: %s Anrufe, %s Sales, %s Stornos', 
           category_display, teamleader_name, formatted_date, NEW.calls, NEW.sales, NEW.cancellations),
    teamleader_name,
    'TEAMLEADER'
  );

  RETURN NEW;
END;
$function$;