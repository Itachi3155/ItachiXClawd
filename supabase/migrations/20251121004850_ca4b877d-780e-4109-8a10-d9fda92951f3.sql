-- Optimize get_agent_distribution_status function
-- Fix 1: Filter slots to only show actual working hours
-- Fix 2: Count only agents working on the specific day for total_agents

DROP FUNCTION IF EXISTS public.get_agent_distribution_status(uuid, date);

CREATE OR REPLACE FUNCTION public.get_agent_distribution_status(p_project_id uuid, p_date date)
RETURNS TABLE(
  hour text, 
  agents_working integer, 
  total_agents integer, 
  distribution_percent numeric, 
  earliest_shift text, 
  latest_shift text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_day_of_week INTEGER;
BEGIN
  -- Get day of week (1 = Monday, ..., 7 = Sunday for ISO)
  v_day_of_week := EXTRACT(ISODOW FROM p_date);

  RETURN QUERY
  WITH 
  -- Calculate actual earliest and latest shift times from weekly_schedules
  shift_bounds AS (
    SELECT 
      MIN(COALESCE(so.shift_start, ws.shift_start))::TEXT as min_start,
      MAX(COALESCE(so.shift_end, ws.shift_end))::TEXT as max_end
    FROM weekly_schedules ws
    INNER JOIN project_agents pa ON ws.agent_id = pa.agent_id
    LEFT JOIN shift_overrides so ON so.agent_id = ws.agent_id AND so.date = p_date
    WHERE pa.project_id = p_project_id
      AND ws.week_start <= p_date
      AND ws.week_start + INTERVAL '6 days' >= p_date
      AND (ws.work_days IS NULL OR v_day_of_week = ANY(ws.work_days))
      -- Exclude "Frei", "Krank", "Urlaub" shift types
      AND COALESCE(so.shift_type, ws.shift_type) NOT IN ('Frei', 'Krank', 'Urlaub')
      -- Exclude 00:00:00 times (safety check)
      AND COALESCE(so.shift_start, ws.shift_start) != '00:00:00'::TIME
      AND COALESCE(so.shift_start, ws.shift_start) IS NOT NULL
      AND COALESCE(so.shift_end, ws.shift_end) IS NOT NULL
      -- Exclude sick days
      AND NOT EXISTS (
        SELECT 1 FROM sick_days sd 
        WHERE sd.agent_id = ws.agent_id AND sd.date = p_date
      )
      -- Exclude vacations
      AND NOT EXISTS (
        SELECT 1 FROM vacations v 
        WHERE v.agent_id = ws.agent_id 
          AND v.status = 'approved'
          AND p_date BETWEEN v.start_date AND v.end_date
      )
  ),
  
  -- Generate 30-minute slots ONLY within actual shift bounds
  half_hourly_slots AS (
    SELECT slot_time
    FROM (
      SELECT TO_CHAR((INTERVAL '1 minute' * slot_minutes)::TIME, 'HH24:MI') as slot_time
      FROM generate_series(0, 1410, 30) as slot_minutes
    ) slots,
    shift_bounds sb
    WHERE slot_time::TIME >= sb.min_start::TIME
      AND slot_time::TIME <= sb.max_end::TIME
  ),
  
  -- Get all agents for the project
  project_agents_list AS (
    SELECT DISTINCT pa.agent_id
    FROM project_agents pa
    WHERE pa.project_id = p_project_id
  ),
  
  -- Count agents working during each 30-min slot
  agent_counts AS (
    SELECT 
      hs.slot_time,
      COUNT(DISTINCT ws.agent_id) as working_count
    FROM half_hourly_slots hs
    LEFT JOIN weekly_schedules ws ON EXISTS (
      SELECT 1 FROM project_agents_list pal WHERE pal.agent_id = ws.agent_id
    )
    LEFT JOIN shift_overrides so ON so.agent_id = ws.agent_id AND so.date = p_date
    WHERE ws.week_start <= p_date
      AND ws.week_start + INTERVAL '6 days' >= p_date
      AND (ws.work_days IS NULL OR v_day_of_week = ANY(ws.work_days))
      -- Exclude "Frei", "Krank", "Urlaub" shift types
      AND COALESCE(so.shift_type, ws.shift_type) NOT IN ('Frei', 'Krank', 'Urlaub')
      -- Check if agent is working during this time slot
      AND (
        (hs.slot_time::TIME >= COALESCE(so.shift_start, ws.shift_start) 
         AND hs.slot_time::TIME < COALESCE(so.shift_end, ws.shift_end))
      )
      -- Exclude sick days
      AND NOT EXISTS (
        SELECT 1 FROM sick_days sd 
        WHERE sd.agent_id = ws.agent_id AND sd.date = p_date
      )
      -- Exclude vacations
      AND NOT EXISTS (
        SELECT 1 FROM vacations v 
        WHERE v.agent_id = ws.agent_id 
          AND v.status = 'approved'
          AND p_date BETWEEN v.start_date AND v.end_date
      )
    GROUP BY hs.slot_time
  ),
  
  -- Count ONLY agents actually scheduled to work on this specific day
  total_count AS (
    SELECT COUNT(DISTINCT ws.agent_id)::INTEGER as total
    FROM weekly_schedules ws
    INNER JOIN project_agents pa ON ws.agent_id = pa.agent_id
    LEFT JOIN shift_overrides so ON so.agent_id = ws.agent_id AND so.date = p_date
    WHERE pa.project_id = p_project_id
      AND ws.week_start <= p_date
      AND ws.week_start + INTERVAL '6 days' >= p_date
      AND (ws.work_days IS NULL OR v_day_of_week = ANY(ws.work_days))
      AND COALESCE(so.shift_type, ws.shift_type) NOT IN ('Frei', 'Krank', 'Urlaub')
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
  )
  
  SELECT 
    hs.slot_time::TEXT as hour,
    COALESCE(ac.working_count, 0)::INTEGER as agents_working,
    tc.total as total_agents,
    CASE 
      WHEN tc.total > 0 THEN ROUND((COALESCE(ac.working_count, 0)::NUMERIC / tc.total::NUMERIC) * 100, 1)
      ELSE 0
    END as distribution_percent,
    COALESCE(sb.min_start, '00:00:00') as earliest_shift,
    COALESCE(sb.max_end, '23:59:59') as latest_shift
  FROM half_hourly_slots hs
  CROSS JOIN total_count tc
  CROSS JOIN shift_bounds sb
  LEFT JOIN agent_counts ac ON hs.slot_time = ac.slot_time
  ORDER BY hs.slot_time;
END;
$$;