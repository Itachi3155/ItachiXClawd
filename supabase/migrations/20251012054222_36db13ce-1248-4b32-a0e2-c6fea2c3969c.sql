-- Add RLS policy for WMF users to view agents in their assigned projects
CREATE POLICY "WMF can view agents in their assigned projects"
ON public.project_agents
FOR SELECT
TO authenticated
USING (
  project_id IN (
    SELECT pw.project_id
    FROM public.project_wmf pw
    JOIN public.users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);