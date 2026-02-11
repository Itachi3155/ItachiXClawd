-- Aktualisiere get_wmf_live_status Funktion mit Sortierung nach Schichttyp und Name
CREATE OR REPLACE FUNCTION public.get_wmf_live_status(
  p_project_id UUID,
  p_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  agent_id UUID,
  agent_name TEXT,
  shift_type TEXT,
  shift_start TIME,
  shift_end TIME,
  planned_hours NUMERIC,
  session_id UUID,
  status TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  gross_hours NUMERIC,
  net_hours NUMERIC,
  delta_hours NUMERIC,
  is_sick BOOLEAN,
  small_pauses JSONB,
  large_pauses JSONB,
  pause_small_total_minutes INTEGER,
  pause_large_total_minutes INTEGER,
  current_pause_start TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  RETURN QUERY
  WITH agent_list AS (
    SELECT 
      pa.agent_id,
      u.name as agent_name
    FROM project_agents pa
    JOIN users u ON pa.agent_id = u.id
    WHERE pa.project_id = p_project_id
  ),
  schedule_info AS (
    SELECT 
      al.agent_id,
      al.agent_name,
      ws.shift_type,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN '08:00'::TIME
        WHEN ws.shift_type = 'mittel' THEN '09:30'::TIME
        WHEN ws.shift_type = 'spaet' THEN '11:30'::TIME
        WHEN ws.shift_type = 'teilzeit' THEN '09:00'::TIME
        ELSE ws.shift_start
      END as shift_start,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN '16:30'::TIME
        WHEN ws.shift_type = 'mittel' THEN '18:00'::TIME
        WHEN ws.shift_type = 'spaet' THEN '20:00'::TIME
        WHEN ws.shift_type = 'teilzeit' THEN '15:00'::TIME
        ELSE ws.shift_end
      END as shift_end,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN 8.5
        WHEN ws.shift_type = 'mittel' THEN 8.5
        WHEN ws.shift_type = 'spaet' THEN 8.5
        WHEN ws.shift_type = 'teilzeit' THEN 6.0
        ELSE EXTRACT(EPOCH FROM (ws.shift_end - ws.shift_start)) / 3600.0
      END as planned_hours
    FROM agent_list al
    LEFT JOIN weekly_schedules ws ON al.agent_id = ws.agent_id
      AND p_date >= ws.week_start
      AND p_date < ws.week_start + INTERVAL '7 days'
  ),
  session_info AS (
    SELECT 
      si.agent_id,
      si.agent_name,
      si.shift_type,
      si.shift_start,
      si.shift_end,
      COALESCE(si.planned_hours, 8.0) as planned_hours,
      wss.id as session_id,
      COALESCE(wss.status, 'logged_out') as status,
      wss.start_time,
      wss.end_time,
      COALESCE(wss.gross_hours, 0) as gross_hours,
      COALESCE(wss.net_hours, 0) as net_hours,
      COALESCE(wss.delta_hours, 0) as delta_hours,
      COALESCE(wss.small_pauses, '[]'::jsonb) as small_pauses,
      COALESCE(wss.large_pauses, '[]'::jsonb) as large_pauses,
      COALESCE(wss.pause_small_total_minutes, 0) as pause_small_total_minutes,
      COALESCE(wss.pause_large_total_minutes, 0) as pause_large_total_minutes,
      wss.current_pause_start
    FROM schedule_info si
    LEFT JOIN work_sessions wss ON si.agent_id = wss.agent_id 
      AND wss.date = p_date
  )
  SELECT 
    si.agent_id,
    si.agent_name,
    COALESCE(si.shift_type, 'nicht_geplant') as shift_type,
    si.shift_start,
    si.shift_end,
    si.planned_hours,
    si.session_id,
    si.status,
    si.start_time,
    si.end_time,
    si.gross_hours,
    si.net_hours,
    si.delta_hours,
    CASE WHEN sd.id IS NOT NULL THEN true ELSE false END as is_sick,
    si.small_pauses,
    si.large_pauses,
    si.pause_small_total_minutes,
    si.pause_large_total_minutes,
    si.current_pause_start
  FROM session_info si
  LEFT JOIN sick_days sd ON si.agent_id = sd.agent_id AND sd.date = p_date
  ORDER BY 
    CASE COALESCE(si.shift_type, 'nicht_geplant')
      WHEN 'frueh' THEN 1
      WHEN 'mittel' THEN 2
      WHEN 'spaet' THEN 3
      WHEN 'teilzeit' THEN 4
      WHEN 'teilzeit_4h' THEN 5
      WHEN 'teilzeit_6h' THEN 6
      WHEN 'nacht' THEN 7
      WHEN 'wochenende' THEN 8
      WHEN 'frei' THEN 9
      WHEN 'krank' THEN 10
      WHEN 'urlaub' THEN 11
      WHEN 'nicht_geplant' THEN 12
      ELSE 99
    END,
    si.agent_name;
END;
$function$;