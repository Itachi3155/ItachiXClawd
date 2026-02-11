-- Fix get_agent_distribution_status to use integer-based generate_series for 30-minute intervals
CREATE OR REPLACE FUNCTION public.get_agent_distribution_status(
  p_project_id UUID,
  p_date DATE
)
RETURNS TABLE (
  hour TEXT,
  agents_working BIGINT,
  total_agents BIGINT,
  distribution_percent NUMERIC,
  earliest_shift TIME,
  latest_shift TIME
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_day_of_week INTEGER;
BEGIN
  v_day_of_week := EXTRACT(DOW FROM p_date);

  RETURN QUERY
  WITH 
  project_agents_list AS (
    SELECT pa.agent_id
    FROM project_agents pa
    WHERE pa.project_id = p_project_id
  ),
  
  agent_schedules AS (
    SELECT 
      ws.agent_id,
      COALESCE(so.shift_start, ws.shift_start) as shift_start,
      COALESCE(so.shift_end, ws.shift_end) as shift_end,
      COALESCE(so.shift_type, ws.shift_type) as shift_type
    FROM weekly_schedules ws
    INNER JOIN project_agents_list pal ON ws.agent_id = pal.agent_id
    LEFT JOIN shift_overrides so ON so.agent_id = ws.agent_id AND so.date = p_date
    WHERE ws.week_start <= p_date 
      AND ws.week_start > p_date - INTERVAL '7 days'
      AND (
        (ws.work_days IS NOT NULL AND v_day_of_week = ANY(ws.work_days))
        OR (ws.work_days IS NULL AND v_day_of_week != ws.day_off)
      )
      AND NOT EXISTS (
        SELECT 1 FROM sick_days sd 
        WHERE sd.agent_id = ws.agent_id AND sd.date = p_date
      )
      AND NOT EXISTS (
        SELECT 1 FROM vacations v 
        WHERE v.agent_id = ws.agent_id 
          AND v.status = 'approved'
          AND p_date BETWEEN v.start_date AND v.end_date
      )
  ),
  
  shift_boundaries AS (
    SELECT 
      MIN(shift_start) as earliest,
      MAX(shift_end) as latest
    FROM agent_schedules
  ),
  
  half_hourly_slots AS (
    SELECT 
      (INTERVAL '1 minute' * slot_minutes)::TIME as slot_time
    FROM generate_series(0, 1410, 30) as slot_minutes
  ),
  
  hourly_distribution AS (
    SELECT 
      hhs.slot_time,
      COUNT(DISTINCT ags.agent_id) as working_count
    FROM half_hourly_slots hhs
    LEFT JOIN agent_schedules ags ON (
      hhs.slot_time >= ags.shift_start AND hhs.slot_time < ags.shift_end
    )
    GROUP BY hhs.slot_time
  ),
  
  total_count AS (
    SELECT COUNT(DISTINCT agent_id)::BIGINT as total
    FROM agent_schedules
  )
  
  SELECT 
    TO_CHAR(hd.slot_time, 'HH24:MI') as hour,
    hd.working_count,
    tc.total as total_agents,
    CASE 
      WHEN tc.total > 0 THEN ROUND((hd.working_count::NUMERIC / tc.total::NUMERIC) * 100, 1)
      ELSE 0
    END as distribution_percent,
    sb.earliest,
    sb.latest
  FROM hourly_distribution hd
  CROSS JOIN total_count tc
  CROSS JOIN shift_boundaries sb
  WHERE hd.working_count > 0 OR tc.total > 0
  ORDER BY hd.slot_time;
END;
$$;