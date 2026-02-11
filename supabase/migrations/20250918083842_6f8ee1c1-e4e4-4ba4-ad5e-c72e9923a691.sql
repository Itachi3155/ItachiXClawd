-- Drop and recreate the get_team_work_summary function
DROP FUNCTION IF EXISTS get_team_work_summary(date, date);

CREATE OR REPLACE FUNCTION get_team_work_summary(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS TABLE (
    agent_id UUID,
    agent_name TEXT,
    total_planned_hours NUMERIC,
    total_actual_hours NUMERIC,
    total_delta_hours NUMERIC,
    sessions_count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    WITH agent_summary AS (
        SELECT 
            ws.agent_id,
            u.name as agent_name,
            SUM(COALESCE(ws.planned_hours, 0)) as total_planned_hours,
            SUM(COALESCE(ws.net_hours, 0)) as total_actual_hours,
            SUM(COALESCE(ws.delta_hours, 0)) as total_delta_hours,
            COUNT(ws.id) as sessions_count
        FROM work_sessions ws
        JOIN users u ON ws.agent_id = u.id
        WHERE ws.date >= p_start_date 
        AND ws.date <= p_end_date
        AND EXISTS (
            SELECT 1 FROM project_agents pa 
            JOIN project_teamleaders pt ON pa.project_id = pt.project_id
            JOIN users tl ON pt.teamleader_id = tl.id
            WHERE pa.agent_id = ws.agent_id 
            AND tl.auth_user_id = auth.uid()
        )
        GROUP BY ws.agent_id, u.name
    )
    SELECT 
        a.agent_id,
        a.agent_name,
        a.total_planned_hours,
        a.total_actual_hours,
        a.total_delta_hours,
        a.sessions_count
    FROM agent_summary a
    ORDER BY a.agent_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;