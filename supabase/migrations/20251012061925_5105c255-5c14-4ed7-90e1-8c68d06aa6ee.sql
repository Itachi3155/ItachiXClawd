-- Add RLS policy for WMF to view users (agents) in their assigned projects
CREATE POLICY "WMF can view agents in their assigned projects"
ON public.users
FOR SELECT
USING (
  -- WMF can see agents that are assigned to projects the WMF manages
  EXISTS (
    SELECT 1
    FROM public.project_agents pa
    JOIN public.project_wmf pw ON pa.project_id = pw.project_id
    JOIN public.users wmf_user ON pw.wmf_id = wmf_user.id
    WHERE pa.agent_id = users.id
    AND wmf_user.auth_user_id = auth.uid()
  )
);