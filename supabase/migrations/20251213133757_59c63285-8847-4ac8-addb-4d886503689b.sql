
CREATE OR REPLACE FUNCTION public.get_team_sessions_today()
RETURNS TABLE(
  agent_id uuid, 
  agent_name text, 
  session_id uuid, 
  status text, 
  start_time timestamp with time zone, 
  end_time timestamp with time zone, 
  gross_hours numeric, 
  net_hours numeric, 
  planned_hours numeric, 
  delta_hours numeric, 
  small_pauses jsonb, 
  large_pauses jsonb, 
  current_pause_start timestamp with time zone, 
  pause_small_total_minutes integer, 
  pause_large_total_minutes integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN QUERY
  WITH agent_data AS (
    SELECT 
      u.id as agent_id,
      u.name as agent_name,
      ws.id as session_id,
      CASE 
        WHEN sd.id IS NOT NULL THEN 'sick'
        WHEN v.id IS NOT NULL THEN 'vacation'
        WHEN wsch.id IS NOT NULL AND NOT (EXTRACT(DOW FROM CURRENT_DATE)::int = ANY(COALESCE(wsch.work_days, '{1,2,3,4,5,6}'::int[]))) THEN 'day_off'
        WHEN ws.status IS NOT NULL THEN ws.status
        ELSE 'logged_out'
      END as computed_status,
      ws.start_time,
      ws.end_time,
      ws.gross_hours,
      ws.net_hours,
      ws.planned_hours,
      ws.delta_hours,
      ws.small_pauses,
      ws.large_pauses,
      ws.current_pause_start,
      ws.pause_small_total_minutes,
      ws.pause_large_total_minutes,
      -- Geplante Startzeit aus weekly_schedule holen
      COALESCE(so.shift_start, wsch.shift_start) as planned_start_time
    FROM users u
    JOIN project_agents pa ON u.id = pa.agent_id
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users tl ON pt.teamleader_id = tl.id
    LEFT JOIN work_sessions ws ON ws.agent_id = u.id AND ws.date = CURRENT_DATE
    LEFT JOIN sick_days sd ON sd.agent_id = u.id AND sd.date = CURRENT_DATE
    LEFT JOIN vacations v ON v.agent_id = u.id 
      AND v.status = 'approved' 
      AND CURRENT_DATE BETWEEN v.start_date AND v.end_date
    LEFT JOIN weekly_schedules wsch ON wsch.agent_id = u.id 
      AND wsch.week_start <= CURRENT_DATE 
      AND wsch.week_start + interval '6 days' >= CURRENT_DATE
    LEFT JOIN shift_overrides so ON so.agent_id = u.id AND so.date = CURRENT_DATE
    WHERE tl.auth_user_id = auth.uid()
  )
  SELECT 
    ad.agent_id,
    ad.agent_name,
    ad.session_id,
    ad.computed_status as status,
    ad.start_time,
    ad.end_time,
    ad.gross_hours,
    ad.net_hours,
    ad.planned_hours,
    ad.delta_hours,
    ad.small_pauses,
    ad.large_pauses,
    ad.current_pause_start,
    ad.pause_small_total_minutes,
    ad.pause_large_total_minutes
  FROM agent_data ad
  ORDER BY 
    -- 1. Geplante (working, pause, logged_out) - sortiert nach Startzeit
    -- 2. Krank
    -- 3. Frei
    -- 4. Urlaub
    CASE ad.computed_status
      WHEN 'working' THEN 1
      WHEN 'pause_small' THEN 1
      WHEN 'pause_large' THEN 1
      WHEN 'logged_out' THEN 1
      WHEN 'sick' THEN 2
      WHEN 'day_off' THEN 3
      WHEN 'vacation' THEN 4
      ELSE 5
    END,
    -- Innerhalb der Geplanten nach Startzeit sortieren
    ad.planned_start_time NULLS LAST,
    ad.agent_name;
END;
$$;
