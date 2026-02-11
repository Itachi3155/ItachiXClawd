-- Add RLS policy for WMF users to view their assigned projects
CREATE POLICY "WMF can view their assigned projects"
ON public.projects
FOR SELECT
TO authenticated
USING (
  id IN (
    SELECT pw.project_id
    FROM public.project_wmf pw
    JOIN public.users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);