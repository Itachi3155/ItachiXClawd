-- WMF kann Work Sessions fuer Agents in ihren Projekten erstellen
CREATE POLICY "WMF can insert work sessions for their project agents"
  ON public.work_sessions 
  FOR INSERT
  TO authenticated
  WITH CHECK (
    -- Der Agent muss in einem Projekt sein, das dem WMF zugewiesen ist
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
    AND
    -- Das Projekt muss dem WMF zugewiesen sein
    project_id IN (
      SELECT pw.project_id
      FROM project_wmf pw
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );