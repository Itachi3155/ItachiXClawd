-- Drop existing function first before recreating with same signature
DROP FUNCTION IF EXISTS public.get_wmf_live_status(uuid, date);

-- Recreate get_wmf_live_status with work_days filter
CREATE OR REPLACE FUNCTION public.get_wmf_live_status(p_project_id UUID, p_date DATE DEFAULT CURRENT_DATE)
RETURNS TABLE(
  agent_id UUID,
  agent_name TEXT,
  status TEXT,
  start_time TIMESTAMPTZ,
  current_pause_start TIMESTAMPTZ,
  pause_small_total_minutes INTEGER,
  pause_large_total_minutes INTEGER,
  shift_type TEXT,
  shift_start TIME,
  shift_end TIME,
  planned_hours NUMERIC,
  is_sick BOOLEAN,
  delta_hours NUMERIC,
  end_time TIMESTAMPTZ,
  gross_hours NUMERIC,
  net_hours NUMERIC,
  session_id UUID,
  large_pauses JSONB,
  small_pauses JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
SET row_security = 'off'
AS $function$
DECLARE
  v_wmf_id UUID;
BEGIN
  -- Get current user's WMF ID
  SELECT id INTO v_wmf_id
  FROM public.users
  WHERE auth_user_id = auth.uid()
  AND role = 'WMF';

  IF v_wmf_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH wmf_projects AS (
    SELECT DISTINCT pw.project_id
    FROM public.project_wmf pw
    WHERE pw.wmf_id = v_wmf_id
  ),
  project_agents_list AS (
    SELECT DISTINCT 
      pa.agent_id,
      u.name as agent_name
    FROM public.project_agents pa
    JOIN wmf_projects wp ON pa.project_id = wp.project_id
    JOIN public.users u ON pa.agent_id = u.id
    WHERE pa.project_id = p_project_id
  ),
  schedule_info AS (
    SELECT 
      al.agent_id,
      al.agent_name,
      COALESCE(sov.shift_type, ws.shift_type, 'nicht_geplant') as shift_type,
      COALESCE(
        sov.shift_start,
        ws.shift_start,
        CASE 
          WHEN ws.shift_type = 'frueh' THEN '08:00'::TIME
          WHEN ws.shift_type = 'mittel' THEN '09:30'::TIME
          WHEN ws.shift_type = 'spaet' THEN '11:30'::TIME
          ELSE NULL
        END
      ) as shift_start,
      COALESCE(
        sov.shift_end,
        ws.shift_end,
        CASE 
          WHEN ws.shift_type = 'frueh' THEN '16:30'::TIME
          WHEN ws.shift_type = 'mittel' THEN '18:00'::TIME
          WHEN ws.shift_type = 'spaet' THEN '20:00'::TIME
          ELSE NULL
        END
      ) as shift_end,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN 8.5
        WHEN ws.shift_type = 'mittel' THEN 8.5
        WHEN ws.shift_type = 'spaet' THEN 8.5
        WHEN ws.shift_type = 'teilzeit' THEN 6.0
        ELSE 8.0
      END as planned_hours
    FROM project_agents_list al
    LEFT JOIN public.shift_overrides sov ON al.agent_id = sov.agent_id
      AND sov.date = p_date
    LEFT JOIN public.weekly_schedules ws ON al.agent_id = ws.agent_id
      AND p_date >= ws.week_start
      AND p_date < ws.week_start + INTERVAL '7 days'
      AND EXTRACT(ISODOW FROM p_date)::INT = ANY(ws.work_days)
  )
  SELECT 
    si.agent_id,
    si.agent_name,
    COALESCE(wss.status, 'logged_out') as status,
    wss.start_time,
    wss.current_pause_start,
    COALESCE(wss.pause_small_total_minutes, 0) as pause_small_total_minutes,
    COALESCE(wss.pause_large_total_minutes, 0) as pause_large_total_minutes,
    si.shift_type,
    si.shift_start,
    si.shift_end,
    COALESCE(si.planned_hours, 0) as planned_hours,
    CASE WHEN sd.id IS NOT NULL THEN true ELSE false END as is_sick,
    COALESCE(wss.delta_hours, 0) as delta_hours,
    wss.end_time,
    COALESCE(wss.gross_hours, 0) as gross_hours,
    COALESCE(wss.net_hours, 0) as net_hours,
    wss.id as session_id,
    wss.large_pauses,
    wss.small_pauses
  FROM schedule_info si
  LEFT JOIN public.work_sessions wss ON si.agent_id = wss.agent_id 
    AND wss.date = p_date
    AND wss.project_id = p_project_id
  LEFT JOIN public.sick_days sd ON si.agent_id = sd.agent_id AND sd.date = p_date
  ORDER BY si.agent_name;
END;
$function$;