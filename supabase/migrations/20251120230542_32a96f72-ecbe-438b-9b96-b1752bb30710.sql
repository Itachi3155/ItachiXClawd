-- Lösche alle peak_time_definitions
DELETE FROM peak_time_definitions;

-- Erstelle neue RPC-Funktion für Agent-Distribution
CREATE OR REPLACE FUNCTION public.get_agent_distribution_status(
  p_project_id UUID,
  p_date DATE
)
RETURNS TABLE(
  hour TEXT,
  agents_working INTEGER,
  total_agents INTEGER,
  distribution_percent NUMERIC,
  earliest_shift TIME,
  latest_shift TIME
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_day_of_week INTEGER;
  v_earliest_shift TIME;
  v_latest_shift TIME;
  v_total_agents INTEGER;
BEGIN
  -- Get day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  v_day_of_week := EXTRACT(DOW FROM p_date);
  
  -- Get all agents assigned to the project
  WITH project_agents_list AS (
    SELECT pa.agent_id
    FROM project_agents pa
    WHERE pa.project_id = p_project_id
  ),
  
  -- Get agent schedules for this day (considering work_days and day_off)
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
  
  -- Get time range
  time_range AS (
    SELECT 
      MIN(shift_start) as earliest,
      MAX(shift_end) as latest,
      COUNT(DISTINCT agent_id)::INTEGER as total
    FROM agent_schedules
  )
  
  SELECT earliest, latest, total 
  INTO v_earliest_shift, v_latest_shift, v_total_agents
  FROM time_range;
  
  -- If no agents scheduled, return empty
  IF v_total_agents = 0 THEN
    RETURN;
  END IF;
  
  -- Generate hourly slots from earliest to latest shift
  RETURN QUERY
  WITH hourly_slots AS (
    SELECT 
      generate_series(
        EXTRACT(HOUR FROM v_earliest_shift)::INTEGER,
        EXTRACT(HOUR FROM v_latest_shift)::INTEGER - 1
      ) as h
  ),
  agent_counts AS (
    SELECT 
      hs.h,
      COUNT(DISTINCT ags.agent_id)::INTEGER as agents_count
    FROM hourly_slots hs
    LEFT JOIN agent_schedules ags ON (
      ags.shift_start <= (hs.h || ':59:59')::TIME 
      AND ags.shift_end > (hs.h || ':00:00')::TIME
    )
    GROUP BY hs.h
  )
  SELECT 
    LPAD(ac.h::TEXT, 2, '0') || ':00' as hour,
    ac.agents_count as agents_working,
    v_total_agents as total_agents,
    CASE 
      WHEN v_total_agents > 0 THEN 
        ROUND((ac.agents_count::NUMERIC / v_total_agents::NUMERIC) * 100, 1)
      ELSE 0
    END as distribution_percent,
    v_earliest_shift as earliest_shift,
    v_latest_shift as latest_shift
  FROM agent_counts ac
  ORDER BY ac.h;
END;
$function$;