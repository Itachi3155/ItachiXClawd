-- Drop the problematic policy
DROP POLICY IF EXISTS "WMF can view agents in their assigned projects" ON public.users;

-- Create a helper function to check if a user is an agent in WMF's projects
CREATE OR REPLACE FUNCTION public.is_agent_in_wmf_projects(agent_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.project_agents pa
    JOIN public.project_wmf pw ON pa.project_id = pw.project_id
    JOIN public.users wmf_user ON pw.wmf_id = wmf_user.id
    WHERE pa.agent_id = agent_user_id
    AND wmf_user.auth_user_id = auth.uid()
  );
$$;

-- Recreate the policy using the security definer function to avoid recursion
CREATE POLICY "WMF can view agents in their assigned projects"
ON public.users
FOR SELECT
USING (
  is_agent_in_wmf_projects(id)
);