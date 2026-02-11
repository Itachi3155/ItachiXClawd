-- Add DELETE policy for teamleaders to delete sales from their projects
CREATE POLICY "Teamleaders can delete sales from their projects" 
ON public.sales 
FOR DELETE 
USING (
  EXISTS (
    SELECT 1
    FROM project_teamleaders pt
    JOIN users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid() 
    AND pt.project_id = sales.project_id
  )
);