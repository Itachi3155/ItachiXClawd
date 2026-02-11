-- Drop and recreate the function with correct calculation from shift_start/shift_end
DROP FUNCTION IF EXISTS get_teamleader_plan_vs_actual(date, date);

CREATE OR REPLACE FUNCTION get_teamleader_plan_vs_actual(
  p_start_date date,
  p_end_date date
)
RETURNS TABLE (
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
    -- Get all agents assigned to projects this teamleader manages
    SELECT DISTINCT pa.agent_id, u.name as agent_name
    FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users u ON pa.agent_id = u.id
    WHERE pt.teamleader_id = v_teamleader_id
  ),
  date_series AS (
    -- Generate all dates in the period
    SELECT generate_series(p_start_date, p_end_date, '1 day'::interval)::date as work_date
  ),
  agent_schedules AS (
    -- Get weekly schedules for each agent and calculate daily hours from shift_start/shift_end
    SELECT 
      ta.agent_id,
      ta.agent_name,
      ds.work_date,
      ws.shift_start,
      ws.shift_end,
      ws.work_days,
      ws.day_off,
      -- Calculate hours from shift_start and shift_end (minus 30 min break)
      CASE 
        WHEN ws.shift_start IS NOT NULL AND ws.shift_end IS NOT NULL THEN
          EXTRACT(EPOCH FROM (ws.shift_end - ws.shift_start)) / 3600.0 - 0.5
        ELSE 0
      END as daily_hours
    FROM teamleader_agents ta
    CROSS JOIN date_series ds
    LEFT JOIN public.weekly_schedules ws ON ws.agent_id = ta.agent_id
      AND ds.work_date >= ws.week_start
      AND ds.work_date < ws.week_start + INTERVAL '7 days'
  ),
  planned_hours_calc AS (
    -- Calculate planned hours per agent, considering work_days and day_off
    SELECT 
      ags.agent_id,
      ags.agent_name,
      SUM(
        CASE 
          -- Check if this day is a work day
          WHEN ags.work_days IS NOT NULL AND EXTRACT(DOW FROM ags.work_date)::int = ANY(ags.work_days) THEN ags.daily_hours
          WHEN ags.work_days IS NULL AND EXTRACT(DOW FROM ags.work_date)::int != COALESCE(ags.day_off, -1) THEN ags.daily_hours
          ELSE 0
        END
      ) as total_planned,
      COUNT(DISTINCT CASE 
        WHEN ags.work_days IS NOT NULL AND EXTRACT(DOW FROM ags.work_date)::int = ANY(ags.work_days) THEN ags.work_date
        WHEN ags.work_days IS NULL AND EXTRACT(DOW FROM ags.work_date)::int != COALESCE(ags.day_off, -1) AND ags.shift_start IS NOT NULL THEN ags.work_date
      END)::integer as work_days_count
    FROM agent_schedules ags
    GROUP BY ags.agent_id, ags.agent_name
  ),
  actual_hours_calc AS (
    -- Get actual hours from work_sessions
    SELECT 
      ws.agent_id,
      COALESCE(SUM(ws.net_hours), 0) as total_actual,
      COALESCE(SUM(ws.productive_hours), 0) as total_productive,
      COUNT(ws.id) as session_count
    FROM public.work_sessions ws
    JOIN teamleader_agents ta ON ws.agent_id = ta.agent_id
    WHERE ws.date BETWEEN p_start_date AND p_end_date
      AND ws.start_time IS NOT NULL
    GROUP BY ws.agent_id
  ),
  sick_days_calc AS (
    -- Count sick days per agent
    SELECT 
      sd.agent_id,
      COUNT(DISTINCT sd.date)::integer as sick_count
    FROM public.sick_days sd
    JOIN teamleader_agents ta ON sd.agent_id = ta.agent_id
    WHERE sd.date BETWEEN p_start_date AND p_end_date
    GROUP BY sd.agent_id
  ),
  vacation_days_calc AS (
    -- Count vacation days per agent
    SELECT 
      v.agent_id,
      COUNT(DISTINCT d.vacation_date)::integer as vacation_count
    FROM public.vacations v
    JOIN teamleader_agents ta ON v.agent_id = ta.agent_id
    CROSS JOIN LATERAL (
      SELECT generate_series(
        GREATEST(v.start_date, p_start_date),
        LEAST(v.end_date, p_end_date),
        '1 day'::interval
      )::date as vacation_date
    ) d
    WHERE v.status = 'approved'
      AND v.start_date <= p_end_date
      AND v.end_date >= p_start_date
    GROUP BY v.agent_id
  )
  SELECT 
    phc.agent_id,
    phc.agent_name,
    COALESCE(phc.total_planned, 0) as total_planned_hours,
    COALESCE(ahc.total_actual, 0) as total_actual_hours,
    COALESCE(ahc.total_productive, 0) as total_productive_hours,
    COALESCE(ahc.total_actual, 0) - COALESCE(phc.total_planned, 0) as total_delta_hours,
    COALESCE(ahc.session_count, 0) as sessions_count,
    COALESCE(phc.work_days_count, 0) as planned_work_days,
    COALESCE(sdc.sick_count, 0) as sick_days,
    COALESCE(vdc.vacation_count, 0) as vacation_days
  FROM planned_hours_calc phc
  LEFT JOIN actual_hours_calc ahc ON phc.agent_id = ahc.agent_id
  LEFT JOIN sick_days_calc sdc ON phc.agent_id = sdc.agent_id
  LEFT JOIN vacation_days_calc vdc ON phc.agent_id = vdc.agent_id
  ORDER BY phc.agent_name;
END;
$$;