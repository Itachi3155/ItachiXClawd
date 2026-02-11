-- First, let's enable the required extensions for cron jobs
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create a function to automatically delete old vacation requests
CREATE OR REPLACE FUNCTION public.cleanup_old_vacation_requests()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Delete vacation requests where end_date is more than 30 days in the past
  DELETE FROM public.vacations 
  WHERE end_date < CURRENT_DATE - INTERVAL '30 days';
  
  -- Log the cleanup
  RAISE NOTICE 'Cleaned up old vacation requests older than 30 days';
END;
$function$;

-- Schedule the cleanup function to run daily at 2 AM
SELECT cron.schedule(
  'cleanup-old-vacations',
  '0 2 * * *', -- daily at 2 AM
  'SELECT public.cleanup_old_vacation_requests();'
);

-- Ensure agents can delete their own vacation requests (might already exist)
DO $$
BEGIN
  -- Check if the policy exists, if not create it
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'vacations' 
    AND policyname = 'Agents can delete their own vacations'
  ) THEN
    CREATE POLICY "Agents can delete their own vacations"
    ON public.vacations
    FOR DELETE
    USING (agent_id IN (
      SELECT users.id
      FROM users
      WHERE users.auth_user_id = auth.uid()
    ));
  END IF;
END $$;

-- Ensure HR can delete all vacation requests (might already exist)
DO $$
BEGIN
  -- Check if the policy exists, if not create it
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'vacations' 
    AND policyname = 'HR can delete all vacations'
  ) THEN
    CREATE POLICY "HR can delete all vacations"
    ON public.vacations
    FOR DELETE
    USING (is_hr());
  END IF;
END $$;