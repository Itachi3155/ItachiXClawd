-- Add RLS policy for WMF to view work sessions of their project agents
CREATE POLICY "WMF can view work sessions for their project agents"
ON work_sessions
FOR SELECT
USING (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);