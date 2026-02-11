-- Fix get_work_corrections_for_project to handle missing user relationships
-- Uses LEFT JOIN instead of INNER JOIN to prevent errors if users are deleted
-- Adds COALESCE for fallback values

CREATE OR REPLACE FUNCTION get_work_corrections_for_project(
  p_project_id UUID,
  p_days_back INTEGER DEFAULT 30
)
RETURNS TABLE (
  id UUID,
  created_at TIMESTAMPTZ,
  action_type TEXT,
  agent_id UUID,
  agent_name TEXT,
  modified_by_id UUID,
  modified_by_name TEXT,
  old_values JSONB,
  new_values JSONB,
  session_date DATE,
  reason TEXT
) 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    wc.id,
    wc.created_at,
    wc.action_type,
    ws.agent_id,
    COALESCE(u1.name, 'Unbekannt') as agent_name,
    wc.teamleader_id as modified_by_id,
    COALESCE(u2.name, 'System') as modified_by_name,
    wc.old_values,
    wc.new_values,
    ws.date as session_date,
    (wc.new_values->>'reason')::TEXT as reason
  FROM work_corrections wc
  JOIN work_sessions ws ON wc.session_id = ws.id
  LEFT JOIN users u1 ON ws.agent_id = u1.id
  LEFT JOIN users u2 ON wc.teamleader_id = u2.id
  WHERE ws.project_id = p_project_id
    AND wc.created_at >= NOW() - (p_days_back || ' days')::INTERVAL
  ORDER BY wc.created_at DESC;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_work_corrections_for_project IS 
'Returns work corrections with LEFT JOIN for users to handle deleted users gracefully';