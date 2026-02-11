-- Restore get_wmf_live_status function
DROP FUNCTION IF EXISTS public.get_wmf_live_status(uuid, date);

CREATE OR REPLACE FUNCTION public.get_wmf_live_status(p_project_id uuid, p_date date DEFAULT CURRENT_DATE)
 RETURNS TABLE(agent_id uuid, agent_name text, session_id uuid, status text, start_time timestamp with time zone, end_time timestamp with time zone, current_pause_start timestamp with time zone, pause_small_total_minutes integer, pause_large_total_minutes integer, gross_hours numeric, net_hours numeric, delta_hours numeric, planned_hours numeric, shift_type text, shift_start time without time zone, shift_end time without time zone, is_sick boolean, small_pauses jsonb, large_pauses jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_wmf_id uuid;
  v_day_of_week INTEGER;
BEGIN
  -- Get WMF user ID
  SELECT id INTO v_wmf_id
  FROM public.users
  WHERE auth_user_id = auth.uid() AND role = 'WMF';

  IF v_wmf_id IS NULL THEN
    RAISE EXCEPTION 'User is not a WMF';
  END IF;

  -- Check if WMF has access to this project
  IF NOT EXISTS (
    SELECT 1 FROM public.project_wmf
    WHERE project_id = p_project_id AND wmf_id = v_wmf_id
  ) THEN
    RAISE EXCEPTION 'WMF does not have access to this project';
  END IF;

  -- Get day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  v_day_of_week := EXTRACT(DOW FROM p_date);

  RETURN QUERY
  WITH shift_info AS (
    SELECT
      u.id AS agent_id,
      u.name AS agent_name,
      COALESCE(so.shift_type, ws.shift_type) AS shift_type,
      COALESCE(so.shift_start, ws.shift_start) AS shift_start,
      COALESCE(so.shift_end, ws.shift_end) AS shift_end,
      CASE WHEN sd.id IS NOT NULL THEN TRUE ELSE FALSE END AS is_sick
    FROM users u
    INNER JOIN project_agents pa ON pa.agent_id = u.id
    LEFT JOIN weekly_schedules ws ON
      ws.agent_id = u.id
      AND ws.week_start <= p_date
      AND ws.week_start > p_date - INTERVAL '7 days'
      AND (
        (ws.work_days IS NOT NULL AND v_day_of_week = ANY(ws.work_days))
        OR (ws.work_days IS NULL AND v_day_of_week != ws.day_off)
      )
    LEFT JOIN shift_overrides so ON
      so.agent_id = u.id
      AND so.date = p_date
    LEFT JOIN sick_days sd ON
      sd.agent_id = u.id
      AND sd.date = p_date
    WHERE pa.project_id = p_project_id
  )
  SELECT
    si.agent_id,
    si.agent_name,
    ws.id AS session_id,
    COALESCE(ws.status, 'logged_out') as status,
    ws.start_time,
    ws.end_time,
    ws.current_pause_start,
    COALESCE(ws.pause_small_total_minutes, 0) as pause_small_total_minutes,
    COALESCE(ws.pause_large_total_minutes, 0) as pause_large_total_minutes,
    ws.gross_hours,
    ws.net_hours,
    ws.delta_hours,
    ws.planned_hours,
    si.shift_type,
    si.shift_start,
    si.shift_end,
    si.is_sick,
    ws.small_pauses,
    ws.large_pauses
  FROM shift_info si
  LEFT JOIN work_sessions ws ON
    ws.agent_id = si.agent_id
    AND ws.project_id = p_project_id
    AND ws.date = p_date
  ORDER BY
    COALESCE(si.shift_start, '23:59'::TIME) ASC,
    si.agent_name ASC;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_wmf_live_status(uuid, date) TO authenticated;