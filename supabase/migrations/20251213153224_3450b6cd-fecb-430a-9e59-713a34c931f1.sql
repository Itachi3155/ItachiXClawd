
-- Drop and recreate get_teamleader_plan_vs_actual with shift_overrides priority
DROP FUNCTION IF EXISTS public.get_teamleader_plan_vs_actual(date, date);

CREATE OR REPLACE FUNCTION public.get_teamleader_plan_vs_actual(p_start_date date, p_end_date date)
 RETURNS TABLE(agent_id uuid, agent_name text, total_planned_hours numeric, total_actual_hours numeric, total_productive_hours numeric, total_delta_hours numeric, sessions_count integer, sick_days integer, vacation_days integer, planned_work_days integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET row_security TO 'off'
AS $function$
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
    SELECT DISTINCT pa.agent_id, u.name as agent_name
    FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users u ON pa.agent_id = u.id
    WHERE pt.teamleader_id = v_teamleader_id
  ),
  date_range AS (
    SELECT generate_series(p_start_date, p_end_date, '1 day'::interval)::date as work_date
  ),
  agent_daily_plan AS (
    SELECT 
      ta.agent_id,
      ta.agent_name,
      dr.work_date,
      EXTRACT(DOW FROM dr.work_date)::int as day_of_week,
      -- Get shift data with priority: 1. Override, 2. Weekly Schedule, 3. Standard
      COALESCE(so.shift_type, ws.shift_type) as shift_type,
      COALESCE(
        so.shift_start,
        ws.shift_start,
        CASE 
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%früh%' THEN '08:00'::TIME
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%mittel%' THEN '09:30'::TIME
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%spät%' THEN '11:30'::TIME
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%teilzeit%' THEN '09:00'::TIME
          ELSE NULL
        END
      ) as shift_start,
      COALESCE(
        so.shift_end,
        ws.shift_end,
        CASE 
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%früh%' THEN '16:30'::TIME
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%mittel%' THEN '18:00'::TIME
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%spät%' THEN '20:00'::TIME
          WHEN COALESCE(so.shift_type, ws.shift_type) ILIKE '%teilzeit%' THEN '15:00'::TIME
          ELSE NULL
        END
      ) as shift_end,
      -- Check if it's a day off
      CASE 
        WHEN so.shift_type ILIKE '%frei%' THEN true
        WHEN ws.work_days IS NOT NULL THEN NOT (EXTRACT(DOW FROM dr.work_date)::int = ANY(ws.work_days))
        WHEN ws.day_off IS NOT NULL THEN EXTRACT(DOW FROM dr.work_date)::int = ws.day_off
        ELSE false
      END as is_day_off,
      -- Check sick days
      (sd.id IS NOT NULL) as is_sick,
      -- Check vacation
      (v.id IS NOT NULL) as is_vacation
    FROM teamleader_agents ta
    CROSS JOIN date_range dr
    LEFT JOIN public.weekly_schedules ws ON ta.agent_id = ws.agent_id
      AND ws.week_start <= dr.work_date
      AND ws.week_start + INTERVAL '6 days' >= dr.work_date
    LEFT JOIN public.shift_overrides so ON ta.agent_id = so.agent_id
      AND so.date = dr.work_date
    LEFT JOIN public.sick_days sd ON ta.agent_id = sd.agent_id
      AND sd.date = dr.work_date
    LEFT JOIN public.vacations v ON ta.agent_id = v.agent_id
      AND v.status = 'approved'
      AND dr.work_date BETWEEN v.start_date AND v.end_date
  ),
  agent_planned AS (
    SELECT 
      adp.agent_id,
      adp.agent_name,
      -- Calculate planned hours based on shift times
      SUM(
        CASE 
          WHEN adp.is_day_off OR adp.is_sick OR adp.is_vacation THEN 0
          WHEN adp.shift_start IS NOT NULL AND adp.shift_end IS NOT NULL THEN
            ROUND((EXTRACT(EPOCH FROM (adp.shift_end - adp.shift_start)) / 3600.0 - 0.5)::numeric, 2)
          ELSE 0
        END
      ) as total_planned_hours,
      COUNT(*) FILTER (WHERE NOT adp.is_day_off AND NOT adp.is_sick AND NOT adp.is_vacation AND adp.shift_type IS NOT NULL) as planned_work_days,
      COUNT(*) FILTER (WHERE adp.is_sick) as sick_days,
      COUNT(*) FILTER (WHERE adp.is_vacation) as vacation_days
    FROM agent_daily_plan adp
    GROUP BY adp.agent_id, adp.agent_name
  ),
  agent_actual AS (
    SELECT 
      ta.agent_id,
      COALESCE(SUM(ws.net_hours), 0) as total_actual_hours,
      COALESCE(SUM(ws.productive_hours), 0) as total_productive_hours,
      COUNT(ws.id) as sessions_count
    FROM teamleader_agents ta
    LEFT JOIN public.work_sessions ws ON ta.agent_id = ws.agent_id
      AND ws.date BETWEEN p_start_date AND p_end_date
      AND ws.start_time IS NOT NULL
    GROUP BY ta.agent_id
  )
  SELECT 
    ap.agent_id,
    ap.agent_name,
    COALESCE(ap.total_planned_hours, 0) as total_planned_hours,
    COALESCE(aa.total_actual_hours, 0) as total_actual_hours,
    COALESCE(aa.total_productive_hours, 0) as total_productive_hours,
    ROUND(COALESCE(aa.total_actual_hours, 0) - COALESCE(ap.total_planned_hours, 0), 2) as total_delta_hours,
    COALESCE(aa.sessions_count, 0)::integer as sessions_count,
    COALESCE(ap.sick_days, 0)::integer as sick_days,
    COALESCE(ap.vacation_days, 0)::integer as vacation_days,
    COALESCE(ap.planned_work_days, 0)::integer as planned_work_days
  FROM agent_planned ap
  LEFT JOIN agent_actual aa ON ap.agent_id = aa.agent_id
  ORDER BY ap.agent_name;
END;
$function$;
