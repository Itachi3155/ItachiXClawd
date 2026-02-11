-- Verbesserte RLS-Policies für WMF Live-Status

-- Policy für work_sessions: WMF kann alle Sessions sehen von Agenten die einen weekly_schedule haben
DROP POLICY IF EXISTS "WMF can view work sessions for their project agents" ON work_sessions;

CREATE POLICY "WMF can view work sessions for scheduled agents"
ON work_sessions
FOR SELECT
USING (
  -- WMF kann Sessions sehen von allen Agenten die in weekly_schedules eingetragen sind
  agent_id IN (
    SELECT DISTINCT ws.agent_id
    FROM weekly_schedules ws
    JOIN project_agents pa ON ws.agent_id = pa.agent_id
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
  OR
  -- Oder direkt über project_agents
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

-- Policy für weekly_schedules: WMF kann alle Schedules sehen
DROP POLICY IF EXISTS "WMF can manage schedules for their project agents" ON weekly_schedules;

CREATE POLICY "WMF can view and manage all schedules for their projects"
ON weekly_schedules
FOR ALL
USING (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

-- Policy für sick_days: WMF kann kranke Agenten sehen
DROP POLICY IF EXISTS "WMF can view sick days for their project agents" ON sick_days;

CREATE POLICY "WMF can view and manage sick days for their projects"
ON sick_days
FOR ALL
USING (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);