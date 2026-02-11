-- Create database function for optimized agent work summary
CREATE OR REPLACE FUNCTION get_agent_work_summary(
  p_agent_id UUID,
  p_project_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  date DATE,
  planned_hours NUMERIC,
  actual_hours NUMERIC,
  delta_hours NUMERIC,
  status TEXT,
  is_sick BOOLEAN,
  is_vacation BOOLEAN,
  shift_type TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ws.date,
    COALESCE(ws.planned_hours, 0) as planned_hours,
    COALESCE(ws.net_hours, 0) as actual_hours,
    COALESCE(ws.delta_hours, 0) as delta_hours,
    ws.status,
    (sd.id IS NOT NULL) as is_sick,
    (v.id IS NOT NULL) as is_vacation,
    COALESCE(sch.shift_type, 'nicht_geplant') as shift_type,
    ws.start_time,
    ws.end_time
  FROM work_sessions ws
  LEFT JOIN sick_days sd ON ws.agent_id = sd.agent_id AND ws.date = sd.date
  LEFT JOIN vacations v ON ws.agent_id = v.agent_id 
    AND ws.date >= v.start_date 
    AND ws.date <= v.end_date
    AND v.status = 'approved'
  LEFT JOIN weekly_schedules sch ON ws.agent_id = sch.agent_id
    AND ws.date >= sch.week_start
    AND ws.date < sch.week_start + INTERVAL '7 days'
  WHERE ws.agent_id = p_agent_id
    AND ws.project_id = p_project_id
    AND ws.date >= p_start_date
    AND ws.date <= p_end_date
  ORDER BY ws.date ASC;
END;
$$;