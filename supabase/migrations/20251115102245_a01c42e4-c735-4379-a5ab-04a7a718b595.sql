-- Allow WMF to update work sessions for their projects
CREATE POLICY "WMF can update work sessions for their projects"
ON work_sessions FOR UPDATE
TO authenticated
USING (
  project_id IN (
    SELECT pw.project_id 
    FROM project_wmf pw
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  project_id IN (
    SELECT pw.project_id 
    FROM project_wmf pw
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

-- Allow WMF to create work corrections (audit logs)
CREATE POLICY "WMF can create work corrections"
ON work_corrections FOR INSERT
TO authenticated
WITH CHECK (
  teamleader_id IN (
    SELECT u.id 
    FROM users u 
    WHERE u.auth_user_id = auth.uid() AND u.role = 'WMF'
  )
);

-- Allow WMF to view work corrections for their projects
CREATE POLICY "WMF can view work corrections for their projects"
ON work_corrections FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM work_sessions ws
    JOIN project_wmf pw ON ws.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE ws.id = work_corrections.session_id
    AND u.auth_user_id = auth.uid()
  )
);