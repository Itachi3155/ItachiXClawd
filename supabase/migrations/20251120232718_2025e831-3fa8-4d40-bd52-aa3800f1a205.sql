-- Fix time axis calculation in get_agent_distribution_status
-- Calculate MIN/MAX directly from weekly_schedules before filtering
-- Fix work_days DOW mismatch (PostgreSQL 0-6 vs array 1-6)

DROP FUNCTION IF EXISTS public.get_agent_distribution_status(uuid, date);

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
AS $$
DECLARE
  v_day_of_week INTEGER;
BEGIN
  -- Get day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  v_day_of_week := EXTRACT(DOW FROM p_date);
  
  RETURN QUERY
  WITH 
  -- Get all agents assigned to the project
  project_agents_list AS (
    SELECT pa.agent_id
    FROM project_agents pa
    WHERE pa.project_id = p_project_id
  ),
  
  -- Calculate time range DIRECTLY from weekly_schedules BEFORE filtering
  time_range AS (
    SELECT 
      COALESCE(
        (SELECT MIN(ws.shift_start) 
         FROM weekly_schedules ws
         INNER JOIN project_agents_list pal ON ws.agent_id = pal.agent_id
         WHERE ws.shift_start IS NOT NULL
           AND ws.week_start <= p_date 
           AND ws.week_start > p_date - INTERVAL '7 days'),
        '08:00:00'::TIME
      ) as earliest,
      COALESCE(
        (SELECT MAX(ws.shift_end)
         FROM weekly_schedules ws
         INNER JOIN project_agents_list pal ON ws.agent_id = pal.agent_id
         WHERE ws.shift_end IS NOT NULL
           AND ws.week_start <= p_date 
           AND ws.week_start > p_date - INTERVAL '7 days'),
        '20:00:00'::TIME
      ) as latest
  ),
  
  -- Get agent schedules for this day with FIXED DOW matching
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
        -- Fix: Convert PostgreSQL DOW (0=Sun, 1=Mon, ..., 6=Sat) 
        -- to work_days format (1=Mon, 2=Tue, ..., 6=Sat, 7=Sun)
        (ws.work_days IS NOT NULL 
         AND CASE WHEN v_day_of_week = 0 THEN 7 ELSE v_day_of_week END = ANY(ws.work_days))
        OR 
        (ws.work_days IS NULL AND v_day_of_week != ws.day_off)
      )
      AND ws.shift_start IS NOT NULL
      AND ws.shift_end IS NOT NULL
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
  
  -- Count total agents scheduled (after all filters)
  total_count AS (
    SELECT COUNT(DISTINCT agent_id)::INTEGER as total
    FROM agent_schedules
  ),
  
  -- Generate hourly slots from earliest to latest shift
  hourly_slots AS (
    SELECT 
      generate_series(
        EXTRACT(HOUR FROM tr.earliest)::INTEGER,
        EXTRACT(HOUR FROM tr.latest)::INTEGER - 1
      ) as h
    FROM time_range tr
  ),
  
  -- Count agents working during each hour
  agent_counts AS (
    SELECT 
      hs.h,
      COUNT(DISTINCT ags.agent_id)::INTEGER as agents_count
    FROM hourly_slots hs
    LEFT JOIN agent_schedules ags ON (
      ags.shift_start IS NOT NULL
      AND ags.shift_start <= (hs.h || ':59:59')::TIME 
      AND ags.shift_end > (hs.h || ':00:00')::TIME
    )
    GROUP BY hs.h
  )
  
  SELECT 
    LPAD(ac.h::TEXT, 2, '0') || ':00' as hour,
    ac.agents_count as agents_working,
    tc.total as total_agents,
    CASE 
      WHEN tc.total > 0 THEN 
        ROUND((ac.agents_count::NUMERIC / tc.total::NUMERIC) * 100, 1)
      ELSE 0
    END as distribution_percent,
    tr.earliest as earliest_shift,
    tr.latest as latest_shift
  FROM agent_counts ac
  CROSS JOIN time_range tr
  CROSS JOIN total_count tc
  ORDER BY ac.h;
END;
$$;