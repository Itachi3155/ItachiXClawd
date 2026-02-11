-- Add RLS policy for teamleaders to view shift overrides of their agents
CREATE POLICY "Teamleaders can view shift overrides for their agents"
ON shift_overrides
FOR SELECT
TO authenticated
USING (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);