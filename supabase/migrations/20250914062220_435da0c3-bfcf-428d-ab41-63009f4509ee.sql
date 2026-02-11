-- Fix trigger for weekly_schedules table
-- First check if there's an existing trigger and remove it
DROP TRIGGER IF EXISTS update_weekly_schedules_updated_at ON public.weekly_schedules;

-- Create a specific trigger function for weekly_schedules that uses modified_at
CREATE OR REPLACE FUNCTION public.update_weekly_schedules_modified_at()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.modified_at = now();
  RETURN NEW;
END;
$function$;

-- Create the trigger on weekly_schedules using the correct field
CREATE TRIGGER update_weekly_schedules_modified_at
  BEFORE UPDATE ON public.weekly_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.update_weekly_schedules_modified_at();