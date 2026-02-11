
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
    END as status,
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
    ws.pause_large_total_minutes
  FROM users u
  -- Finde alle Agenten im Projekt des Teamleiters
  JOIN project_agents pa ON u.id = pa.agent_id
  JOIN project_teamleaders pt ON pa.project_id = pt.project_id
  JOIN users tl ON pt.teamleader_id = tl.id
  -- LEFT JOIN: Hole Session falls vorhanden
  LEFT JOIN work_sessions ws ON ws.agent_id = u.id AND ws.date = CURRENT_DATE
  -- LEFT JOIN: Pruefe auf Krankheit
  LEFT JOIN sick_days sd ON sd.agent_id = u.id AND sd.date = CURRENT_DATE
  -- LEFT JOIN: Pruefe auf Urlaub
  LEFT JOIN vacations v ON v.agent_id = u.id 
    AND v.status = 'approved' 
    AND CURRENT_DATE BETWEEN v.start_date AND v.end_date
  -- LEFT JOIN: Hole Wochenplan fuer freie Tage
  LEFT JOIN weekly_schedules wsch ON wsch.agent_id = u.id 
    AND wsch.week_start <= CURRENT_DATE 
    AND wsch.week_start + interval '6 days' >= CURRENT_DATE
  WHERE tl.auth_user_id = auth.uid()
  ORDER BY 
    -- Aktive zuerst, dann Pause, dann abgemeldet, dann Krank/Urlaub/Frei
    CASE 
      WHEN ws.status = 'working' THEN 1
      WHEN ws.status IN ('pause_small', 'pause_large') THEN 2
      WHEN ws.status = 'logged_out' THEN 3
      WHEN ws.status IS NULL AND sd.id IS NULL AND v.id IS NULL THEN 4
      WHEN sd.id IS NOT NULL THEN 5
      WHEN v.id IS NOT NULL THEN 6
      ELSE 7
    END,
    u.name;
END;
$$;
