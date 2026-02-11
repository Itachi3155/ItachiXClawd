
-- Drop existing function if exists
DROP FUNCTION IF EXISTS public.get_teamleader_plan_vs_actual(date, date);

-- Create new comprehensive function for Plan vs Actual with productivity
CREATE OR REPLACE FUNCTION public.get_teamleader_plan_vs_actual(
  p_start_date date,
  p_end_date date
)
RETURNS TABLE(
  agent_id uuid,
  agent_name text,
  total_planned_hours numeric,
  total_actual_hours numeric,
  total_productive_hours numeric,
  total_delta_hours numeric,
  sessions_count bigint,
  planned_work_days integer,
  sick_days integer,
  vacation_days integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
SET row_security TO 'off'
AS $$
DECLARE
  v_teamleader_id uuid;
BEGIN
  -- Get current user's teamleader ID
  SELECT id INTO v_teamleader_id
  FROM public.users
  WHERE auth_user_id = auth.uid()
  AND role = 'TEAMLEADER';

  IF v_teamleader_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH teamleader_agents AS (
    -- Get all agents assigned to teamleader's projects
    SELECT DISTINCT pa.agent_id, u.name as agent_name
    FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users u ON pa.agent_id = u.id
    WHERE pt.teamleader_id = v_teamleader_id
  ),
  date_series AS (
    -- Generate all dates in the range
    SELECT generate_series(p_start_date, p_end_date, '1 day'::interval)::date as work_date
  ),
  agent_schedules AS (
    -- Get schedule for each agent for each day in range
    SELECT 
      ta.agent_id,
      ta.agent_name,
      ds.work_date,
      ws.shift_type,
      ws.work_days,
      ws.day_off,
      ws.shift_start,
      ws.shift_end,
      -- Calculate hours per shift type
      CASE 
        WHEN ws.shift_type = 'frueh' THEN 8.5
        WHEN ws.shift_type = 'mittel' THEN 8.5
        WHEN ws.shift_type = 'spaet' THEN 8.5
        WHEN ws.shift_type = 'teilzeit' THEN 6.0
        WHEN ws.shift_type = 'custom' AND ws.shift_start IS NOT NULL AND ws.shift_end IS NOT NULL THEN
          EXTRACT(EPOCH FROM (ws.shift_end - ws.shift_start)) / 3600.0 - 0.5 -- subtract 30min break
        ELSE 8.0
      END as daily_hours,
      -- Check if this is a work day
      CASE 
        WHEN ws.work_days IS NOT NULL THEN 
          EXTRACT(DOW FROM ds.work_date)::int = ANY(ws.work_days)
        ELSE 
          EXTRACT(DOW FROM ds.work_date)::int != COALESCE(ws.day_off, -1)
      END as is_work_day
    FROM teamleader_agents ta
    CROSS JOIN date_series ds
    LEFT JOIN public.weekly_schedules ws ON ws.agent_id = ta.agent_id
      AND ds.work_date >= ws.week_start
      AND ds.work_date < ws.week_start + INTERVAL '7 days'
  ),
  sick_day_counts AS (
    -- Count sick days per agent in range
    SELECT 
      ta.agent_id,
      COUNT(sd.id)::integer as sick_count
    FROM teamleader_agents ta
    LEFT JOIN public.sick_days sd ON sd.agent_id = ta.agent_id
      AND sd.date BETWEEN p_start_date AND p_end_date
    GROUP BY ta.agent_id
  ),
  vacation_day_counts AS (
    -- Count vacation days per agent in range
    SELECT 
      ta.agent_id,
      COUNT(*)::integer as vacation_count
    FROM teamleader_agents ta
    LEFT JOIN public.vacations v ON v.agent_id = ta.agent_id
      AND v.status = 'approved'
    LEFT JOIN LATERAL (
      SELECT generate_series(
        GREATEST(v.start_date, p_start_date),
        LEAST(v.end_date, p_end_date),
        '1 day'::interval
      )::date as vacation_date
    ) vd ON true
    WHERE vd.vacation_date IS NOT NULL
    GROUP BY ta.agent_id
  ),
  planned_hours_calc AS (
    -- Calculate total planned hours per agent
    SELECT 
      ags.agent_id,
      ags.agent_name,
      SUM(CASE WHEN ags.is_work_day AND ags.shift_type IS NOT NULL THEN ags.daily_hours ELSE 0 END) as raw_planned_hours,
      COUNT(CASE WHEN ags.is_work_day AND ags.shift_type IS NOT NULL THEN 1 END)::integer as work_days_count
    FROM agent_schedules ags
    GROUP BY ags.agent_id, ags.agent_name
  ),
  actual_hours_calc AS (
    -- Get actual hours from work sessions
    SELECT 
      ta.agent_id,
      COALESCE(SUM(ws.net_hours), 0) as actual_hours,
      COALESCE(SUM(ws.productive_hours), 0) as productive_hours,
      COUNT(ws.id) as session_count
    FROM teamleader_agents ta
    LEFT JOIN public.work_sessions ws ON ws.agent_id = ta.agent_id
      AND ws.date BETWEEN p_start_date AND p_end_date
      AND ws.start_time IS NOT NULL
    GROUP BY ta.agent_id
  )
  SELECT 
    phc.agent_id,
    phc.agent_name,
    -- Reduce planned hours by sick and vacation days
    ROUND(GREATEST(0, phc.raw_planned_hours - 
      (COALESCE(sdc.sick_count, 0) + COALESCE(vdc.vacation_count, 0)) * 
      (CASE WHEN phc.work_days_count > 0 THEN phc.raw_planned_hours / phc.work_days_count ELSE 8.0 END)
    ), 2) as total_planned_hours,
    ROUND(COALESCE(ahc.actual_hours, 0), 2) as total_actual_hours,
    ROUND(COALESCE(ahc.productive_hours, 0), 2) as total_productive_hours,
    ROUND(COALESCE(ahc.actual_hours, 0) - 
      GREATEST(0, phc.raw_planned_hours - 
        (COALESCE(sdc.sick_count, 0) + COALESCE(vdc.vacation_count, 0)) * 
        (CASE WHEN phc.work_days_count > 0 THEN phc.raw_planned_hours / phc.work_days_count ELSE 8.0 END)
      ), 2) as total_delta_hours,
    COALESCE(ahc.session_count, 0) as sessions_count,
    COALESCE(phc.work_days_count, 0) as planned_work_days,
    COALESCE(sdc.sick_count, 0) as sick_days,
    COALESCE(vdc.vacation_count, 0) as vacation_days
  FROM planned_hours_calc phc
  LEFT JOIN sick_day_counts sdc ON sdc.agent_id = phc.agent_id
  LEFT JOIN vacation_day_counts vdc ON vdc.agent_id = phc.agent_id
  LEFT JOIN actual_hours_calc ahc ON ahc.agent_id = phc.agent_id
  ORDER BY phc.agent_name;
END;
$$;
