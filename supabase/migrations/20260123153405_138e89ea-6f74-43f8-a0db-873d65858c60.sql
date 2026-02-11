-- Add RLS policy for agents to view salary config for their projects
-- This enables agents to see custom bonus column names set by their teamleader

CREATE POLICY "Agents can view salary config for their projects"
ON project_salary_config
FOR SELECT
USING (
  project_id IN (
    SELECT pa.project_id 
    FROM project_agents pa 
    JOIN users u ON pa.agent_id = u.id 
    WHERE u.auth_user_id = auth.uid()
  )
);