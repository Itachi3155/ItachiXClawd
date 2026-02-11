
-- Drop and recreate get_wmf_live_status function with proper shift time fallback logic
DROP FUNCTION IF EXISTS public.get_wmf_live_status(uuid, date);

CREATE OR REPLACE FUNCTION public.get_wmf_live_status(p_project_id uuid, p_date date DEFAULT CURRENT_DATE)
RETURNS TABLE(
  agent_id uuid,
  agent_name text,
  status text,
  start_time timestamp with time zone,
  end_time timestamp with time zone,
  current_pause_start timestamp with time zone,
  pause_small_total_minutes integer,
  pause_large_total_minutes integer,
  small_pauses jsonb,
  large_pauses jsonb,
  shift_type text,
  shift_start time without time zone,
  shift_end time without time zone,
  planned_hours numeric,
  gross_hours numeric,
  net_hours numeric,
  delta_hours numeric,
  is_sick boolean,
  session_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
SET row_security TO 'off'
AS $function$
DECLARE
  v_day_of_week int;
BEGIN
  -- Get day of week (0=Sunday, 1=Monday, ..., 6=Saturday)
  v_day_of_week := EXTRACT(DOW FROM p_date)::int;

  RETURN QUERY
  WITH project_agents_list AS (
    SELECT DISTINCT 
      pa.agent_id,
      u.name as agent_name
    FROM public.project_agents pa
    JOIN public.users u ON pa.agent_id = u.id
    WHERE pa.project_id = p_project_id
  ),
  agent_schedules AS (
    SELECT 
      pal.agent_id,
      pal.agent_name,
      -- Prioritaet: 1. Override, 2. Weekly Schedule
      COALESCE(so.shift_type, ws.shift_type) as raw_shift_type,
      -- Shift Start: 1. Override, 2. Weekly Schedule, 3. Standard basierend auf shift_type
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
      ) as calc_shift_start,
      -- Shift End: 1. Override, 2. Weekly Schedule, 3. Standard basierend auf shift_type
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
      ) as calc_shift_end,
      -- Frei-Erkennung: 1. Override sagt frei, 2. work_days, 3. day_off
      CASE 
        WHEN so.shift_type ILIKE '%frei%' THEN true
        WHEN ws.work_days IS NOT NULL THEN NOT (v_day_of_week = ANY(ws.work_days))
        WHEN ws.day_off IS NOT NULL THEN v_day_of_week = ws.day_off
        ELSE false
      END as is_day_off
    FROM project_agents_list pal
    LEFT JOIN public.weekly_schedules ws ON pal.agent_id = ws.agent_id
      AND ws.week_start <= p_date
      AND ws.week_start + INTERVAL '6 days' >= p_date
    LEFT JOIN public.shift_overrides so ON pal.agent_id = so.agent_id
      AND so.date = p_date
  )
  SELECT 
    ags.agent_id,
    ags.agent_name,
    COALESCE(wss.status, 'logged_out') as status,
    wss.start_time,
    wss.end_time,
    wss.current_pause_start,
    COALESCE(wss.pause_small_total_minutes, 0) as pause_small_total_minutes,
    COALESCE(wss.pause_large_total_minutes, 0) as pause_large_total_minutes,
    wss.small_pauses,
    wss.large_pauses,
    -- Shift Type: Frei wenn Tag frei ist
    CASE 
      WHEN ags.is_day_off THEN 'Frei'
      ELSE COALESCE(ags.raw_shift_type, 'nicht_geplant')
    END as shift_type,
    -- Shift Start/End: NULL wenn Tag frei ist
    CASE WHEN ags.is_day_off THEN NULL ELSE ags.calc_shift_start END as shift_start,
    CASE WHEN ags.is_day_off THEN NULL ELSE ags.calc_shift_end END as shift_end,
    -- Planned Hours: Aus Schichtzeiten berechnen
    CASE 
      WHEN ags.is_day_off THEN 0
      WHEN ags.calc_shift_start IS NOT NULL AND ags.calc_shift_end IS NOT NULL THEN
        ROUND((EXTRACT(EPOCH FROM (ags.calc_shift_end - ags.calc_shift_start)) / 3600.0 - 0.5)::numeric, 2)
      ELSE 0
    END as planned_hours,
    COALESCE(wss.gross_hours, 0) as gross_hours,
    COALESCE(wss.net_hours, 0) as net_hours,
    COALESCE(wss.delta_hours, 0) as delta_hours,
    CASE WHEN sd.id IS NOT NULL THEN true ELSE false END as is_sick,
    wss.id as session_id
  FROM agent_schedules ags
  LEFT JOIN public.work_sessions wss ON ags.agent_id = wss.agent_id 
    AND wss.date = p_date
    AND wss.project_id = p_project_id
  LEFT JOIN public.sick_days sd ON ags.agent_id = sd.agent_id AND sd.date = p_date
  ORDER BY 
    CASE 
      WHEN ags.is_day_off THEN 99
      WHEN sd.id IS NOT NULL THEN 98
      WHEN ags.raw_shift_type ILIKE '%früh%' THEN 1
      WHEN ags.raw_shift_type ILIKE '%mittel%' THEN 2
      WHEN ags.raw_shift_type ILIKE '%spät%' THEN 3
      WHEN ags.raw_shift_type ILIKE '%teilzeit%' THEN 4
      ELSE 50
    END,
    ags.calc_shift_start NULLS LAST,
    ags.agent_name;
END;
$function$;
