-- PUNKT 1: Backend-Migration für sekundengenaue Zeiterfassung

-- 1.1 Optimierter Trigger mit Sekunden-Genauigkeit
CREATE OR REPLACE FUNCTION sync_pause_fields_from_jsonb()
RETURNS TRIGGER AS $$
BEGIN
  -- Sync small_pauses → pause_small_start/end (nur erste Pause für Rückwärtskompatibilität)
  IF jsonb_array_length(COALESCE(NEW.small_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_small_start := (NEW.small_pauses->0->>'start')::TIMESTAMPTZ;
    NEW.pause_small_end := (NEW.small_pauses->0->>'end')::TIMESTAMPTZ;
  ELSE
    NEW.pause_small_start := NULL;
    NEW.pause_small_end := NULL;
  END IF;

  -- Sync large_pauses → pause_large_start/end (nur erste Pause)
  IF jsonb_array_length(COALESCE(NEW.large_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_large_start := (NEW.large_pauses->0->>'start')::TIMESTAMPTZ;
    NEW.pause_large_end := (NEW.large_pauses->0->>'end')::TIMESTAMPTZ;
  ELSE
    NEW.pause_large_start := NULL;
    NEW.pause_large_end := NULL;
  END IF;

  -- Berechne Gesamtpausenzeit aus JSONB mit SEKUNDEN-Genauigkeit (gerundet auf Minuten)
  NEW.pause_small_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMPTZ - 
        (pause->>'start')::TIMESTAMPTZ
      )) / 60
    )::NUMERIC, 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  );

  NEW.pause_large_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMPTZ - 
        (pause->>'start')::TIMESTAMPTZ
      )) / 60
    )::NUMERIC, 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1.2 RPC: Detaillierte Pausenhistorie einer Session
CREATE OR REPLACE FUNCTION get_pause_history(p_session_id UUID)
RETURNS TABLE (
  pause_type TEXT,
  pause_number INTEGER,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  duration_seconds INTEGER,
  duration_display TEXT,
  is_active BOOLEAN
) 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH small_pause_list AS (
    SELECT 
      'klein'::TEXT as p_type,
      ROW_NUMBER() OVER (ORDER BY (pause->>'start')::TIMESTAMPTZ)::INTEGER as p_number,
      (pause->>'start')::TIMESTAMPTZ as p_start,
      (pause->>'end')::TIMESTAMPTZ as p_end,
      CASE 
        WHEN pause->>'end' IS NOT NULL 
        THEN EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER
        ELSE NULL
      END as p_duration,
      CASE 
        WHEN pause->>'end' IS NOT NULL THEN
          LPAD(FLOOR(EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER / 3600)::TEXT, 2, '0') || ':' ||
          LPAD(FLOOR((EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER % 3600) / 60)::TEXT, 2, '0') || ':' ||
          LPAD((EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER % 60)::TEXT, 2, '0')
        ELSE 'läuft...'
      END as p_display,
      (pause->>'end' IS NULL)::BOOLEAN as p_active
    FROM work_sessions ws
    CROSS JOIN jsonb_array_elements(ws.small_pauses) pause
    WHERE ws.id = p_session_id
  ),
  large_pause_list AS (
    SELECT 
      'gross'::TEXT as p_type,
      ROW_NUMBER() OVER (ORDER BY (pause->>'start')::TIMESTAMPTZ)::INTEGER as p_number,
      (pause->>'start')::TIMESTAMPTZ as p_start,
      (pause->>'end')::TIMESTAMPTZ as p_end,
      CASE 
        WHEN pause->>'end' IS NOT NULL 
        THEN EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER
        ELSE NULL
      END as p_duration,
      CASE 
        WHEN pause->>'end' IS NOT NULL THEN
          LPAD(FLOOR(EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER / 3600)::TEXT, 2, '0') || ':' ||
          LPAD(FLOOR((EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER % 3600) / 60)::TEXT, 2, '0') || ':' ||
          LPAD((EXTRACT(EPOCH FROM ((pause->>'end')::TIMESTAMPTZ - (pause->>'start')::TIMESTAMPTZ))::INTEGER % 60)::TEXT, 2, '0')
        ELSE 'läuft...'
      END as p_display,
      (pause->>'end' IS NULL)::BOOLEAN as p_active
    FROM work_sessions ws
    CROSS JOIN jsonb_array_elements(ws.large_pauses) pause
    WHERE ws.id = p_session_id
  )
  SELECT * FROM small_pause_list
  UNION ALL
  SELECT * FROM large_pause_list
  ORDER BY p_start;
END;
$$ LANGUAGE plpgsql;

-- 1.3 RPC: Teamleiter - Heutige Sessions mit Pausenhistorie
CREATE OR REPLACE FUNCTION get_team_sessions_today()
RETURNS TABLE (
  agent_id UUID,
  agent_name TEXT,
  session_id UUID,
  status TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  gross_hours NUMERIC,
  net_hours NUMERIC,
  planned_hours NUMERIC,
  delta_hours NUMERIC,
  small_pauses JSONB,
  large_pauses JSONB,
  current_pause_start TIMESTAMPTZ,
  pause_small_total_minutes INTEGER,
  pause_large_total_minutes INTEGER
) 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ws.agent_id,
    u.name as agent_name,
    ws.id as session_id,
    ws.status,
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
  FROM work_sessions ws
  JOIN users u ON ws.agent_id = u.id
  WHERE ws.date = CURRENT_DATE
    AND ws.agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      JOIN users tl ON pt.teamleader_id = tl.id
      WHERE tl.auth_user_id = auth.uid()
    )
  ORDER BY u.name;
END;
$$ LANGUAGE plpgsql;

-- 1.4 RPC: WMF - Live-Status mit voller Pausenhistorie
CREATE OR REPLACE FUNCTION get_wmf_live_status(p_project_id UUID, p_date DATE DEFAULT CURRENT_DATE)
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
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day_of_week INTEGER;
BEGIN
  v_day_of_week := EXTRACT(ISODOW FROM p_date)::INTEGER;
  IF v_day_of_week = 7 THEN v_day_of_week := 0; END IF;
  
  RETURN QUERY
  SELECT 
    u.id as agent_id,
    u.name as agent_name,
    COALESCE(ws_sched.shift_type, 'nicht_geplant')::TEXT as shift_type,
    ws_sched.shift_start,
    ws_sched.shift_end,
    CASE COALESCE(ws_sched.shift_type, 'nicht_geplant')
      WHEN 'frueh' THEN 8.5
      WHEN 'mittel' THEN 8.5
      WHEN 'spaet' THEN 8.5
      WHEN 'teilzeit' THEN 6.0
      ELSE 8.0
    END as planned_hours,
    ws_today.id as session_id,
    COALESCE(ws_today.status, 'logged_out')::TEXT as status,
    ws_today.start_time,
    ws_today.end_time,
    COALESCE(ws_today.gross_hours, 0) as gross_hours,
    COALESCE(ws_today.net_hours, 0) as net_hours,
    COALESCE(ws_today.delta_hours, 0) as delta_hours,
    EXISTS(SELECT 1 FROM sick_days sd WHERE sd.agent_id = u.id AND sd.date = p_date) as is_sick,
    COALESCE(ws_today.small_pauses, '[]'::jsonb) as small_pauses,
    COALESCE(ws_today.large_pauses, '[]'::jsonb) as large_pauses,
    COALESCE(ws_today.pause_small_total_minutes, 0)::INTEGER as pause_small_total_minutes,
    COALESCE(ws_today.pause_large_total_minutes, 0)::INTEGER as pause_large_total_minutes,
    ws_today.current_pause_start
  FROM users u
  JOIN project_agents pa ON u.id = pa.agent_id
  LEFT JOIN weekly_schedules ws_sched ON u.id = ws_sched.agent_id
    AND p_date >= ws_sched.week_start
    AND p_date < ws_sched.week_start + INTERVAL '7 days'
    AND v_day_of_week = ANY(ws_sched.work_days)
  LEFT JOIN work_sessions ws_today ON u.id = ws_today.agent_id
    AND ws_today.date = p_date
  WHERE pa.project_id = p_project_id
  ORDER BY 
    CASE 
      WHEN EXISTS(SELECT 1 FROM sick_days WHERE agent_id = u.id AND date = p_date) THEN 1
      WHEN ws_today.status IN ('working', 'logged_in') THEN 2
      WHEN ws_today.status IN ('pause_small', 'pause_large') THEN 3
      ELSE 4
    END,
    u.name;
END;
$$ LANGUAGE plpgsql;

-- Rechte vergeben
GRANT EXECUTE ON FUNCTION get_pause_history(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_team_sessions_today() TO authenticated;
GRANT EXECUTE ON FUNCTION get_wmf_live_status(UUID, DATE) TO authenticated;