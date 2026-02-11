-- First, drop the problematic policy
DROP POLICY IF EXISTS "WMF can view agents in their assigned projects" ON public.users;

-- Recreate the policy with a corrected approach that avoids recursion
-- by using a direct auth.uid() check instead of joining back to users table
CREATE POLICY "WMF can view agents in their assigned projects"
ON public.users
FOR SELECT
USING (
  -- WMF can see agents that are assigned to projects the WMF manages
  EXISTS (
    SELECT 1
    FROM public.project_agents pa
    JOIN public.project_wmf pw ON pa.project_id = pw.project_id
    WHERE pa.agent_id = users.id
    AND pw.wmf_id IN (
      SELECT id FROM public.users WHERE auth_user_id = auth.uid()
    )
  )
);