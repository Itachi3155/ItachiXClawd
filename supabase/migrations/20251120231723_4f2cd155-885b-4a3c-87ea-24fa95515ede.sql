-- Fix NULL handling in get_agent_distribution_status function
-- Add filters for NULL shift times and proper fallbacks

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
  
  -- Get agent schedules for this day (considering work_days and day_off)
  -- FILTER OUT NULL shift times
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
  
  -- Get time range with fallback for empty days
  time_range AS (
    SELECT 
      COALESCE(MIN(shift_start), '00:00:00'::TIME) as earliest,
      COALESCE(MAX(shift_end), '23:59:59'::TIME) as latest,
      COUNT(DISTINCT agent_id)::INTEGER as total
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
    WHERE tr.total > 0
  ),
  
  -- Count agents working during each hour with NULL check
  agent_counts AS (
    SELECT 
      hs.h,
      COUNT(DISTINCT ags.agent_id)::INTEGER as agents_count
    FROM hourly_slots hs
    CROSS JOIN time_range tr
    LEFT JOIN agent_schedules ags ON (
      ags.shift_start IS NOT NULL
      AND ags.shift_start <= (hs.h || ':59:59')::TIME 
      AND ags.shift_end > (hs.h || ':00:00')::TIME
    )
    GROUP BY hs.h, tr.total
  )
  
  SELECT 
    LPAD(ac.h::TEXT, 2, '0') || ':00' as hour,
    ac.agents_count as agents_working,
    tr.total as total_agents,
    CASE 
      WHEN tr.total > 0 THEN 
        ROUND((ac.agents_count::NUMERIC / tr.total::NUMERIC) * 100, 1)
      ELSE 0
    END as distribution_percent,
    tr.earliest as earliest_shift,
    tr.latest as latest_shift
  FROM agent_counts ac
  CROSS JOIN time_range tr
  ORDER BY ac.h;
END;
$$;