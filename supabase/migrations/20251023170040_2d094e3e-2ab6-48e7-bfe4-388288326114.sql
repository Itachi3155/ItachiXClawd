-- Fix RLS policies for Teamleader to enable proper data loading

-- Step 1: Secure get_current_user_id() function with SET row_security = off
CREATE OR REPLACE FUNCTION public.get_current_user_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
BEGIN
  RETURN (SELECT id FROM public.users WHERE auth_user_id = auth.uid());
END;
$function$;

-- Step 2: Create new helper function for Teamleader (analog to WMF pattern)
CREATE OR REPLACE FUNCTION public.is_agent_in_teamleader_projects(agent_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users tl ON pt.teamleader_id = tl.id
    WHERE pa.agent_id = agent_user_id
    AND tl.auth_user_id = auth.uid()
  );
END;
$function$;

-- Step 3: Drop old complex policy on users table
DROP POLICY IF EXISTS "Teamleaders can view their agents' user data" ON public.users;

-- Step 4: Create new simplified policy using the helper function
CREATE POLICY "Teamleaders can view their agents' user data"
ON public.users
FOR SELECT
TO authenticated
USING (public.is_agent_in_teamleader_projects(id));