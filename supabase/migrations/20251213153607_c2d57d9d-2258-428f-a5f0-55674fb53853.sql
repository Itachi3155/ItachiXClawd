-- Fix get_teamleader_live_status to use shift_overrides priority
CREATE OR REPLACE FUNCTION public.get_teamleader_live_status(p_date date DEFAULT CURRENT_DATE)
 RETURNS TABLE(agent_id uuid, agent_name text, status text, start_time timestamp with time zone, current_pause_start timestamp with time zone, pause_small_total_minutes integer, pause_large_total_minutes integer, shift_type text, shift_start time without time zone, shift_end time without time zone, planned_hours numeric, is_sick boolean, project_id uuid, project_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET row_security TO 'off'
AS $function$
DECLARE
  v_teamleader_id uuid;
  v_day_of_week int;
BEGIN
  -- Get current user's teamleader ID
  SELECT id INTO v_teamleader_id
  FROM public.users
  WHERE auth_user_id = auth.uid()
  AND role = 'TEAMLEADER';

  IF v_teamleader_id IS NULL THEN
    RETURN;
  END IF;

  -- Get day of week (0=Sunday, 1=Monday, ..., 6=Saturday)
  v_day_of_week := EXTRACT(DOW FROM p_date)::int;

  RETURN QUERY
  WITH teamleader_projects AS (
    SELECT DISTINCT pt.project_id
    FROM public.project_teamleaders pt
    WHERE pt.teamleader_id = v_teamleader_id
  ),
  project_agents_list AS (
    SELECT DISTINCT 
      pa.agent_id,
      pa.project_id,
      u.name as agent_name,
      p.name as project_name
    FROM public.project_agents pa
    JOIN teamleader_projects tp ON pa.project_id = tp.project_id
    JOIN public.users u ON pa.agent_id = u.id
    JOIN public.projects p ON pa.project_id = p.id
  ),
  agent_schedules AS (
    SELECT 
      pal.agent_id,
      pal.project_id,
      pal.agent_name,
      pal.project_name,
      -- Shift type: 1. Override, 2. Weekly Schedule
      COALESCE(so.shift_type, ws.shift_type) as raw_shift_type,
      -- Shift start: 1. Override, 2. Weekly Schedule, 3. Standard based on shift_type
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
      -- Shift end: 1. Override, 2. Weekly Schedule, 3. Standard based on shift_type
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
      -- Check if it's a day off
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
    wss.current_pause_start,
    COALESCE(wss.pause_small_total_minutes, 0) as pause_small_total_minutes,
    COALESCE(wss.pause_large_total_minutes, 0) as pause_large_total_minutes,
    -- Set shift_type to 'Frei' when it's a day off
    CASE 
      WHEN ags.is_day_off THEN 'Frei'
      ELSE COALESCE(ags.raw_shift_type, 'nicht_geplant')
    END as shift_type,
    -- Set shift times to NULL when it's a day off
    CASE WHEN ags.is_day_off THEN NULL ELSE ags.calc_shift_start END as shift_start,
    CASE WHEN ags.is_day_off THEN NULL ELSE ags.calc_shift_end END as shift_end,
    -- Calculate planned hours from shift times
    CASE 
      WHEN ags.is_day_off THEN 0
      WHEN ags.calc_shift_start IS NOT NULL AND ags.calc_shift_end IS NOT NULL THEN
        ROUND((EXTRACT(EPOCH FROM (ags.calc_shift_end - ags.calc_shift_start)) / 3600.0 - 0.5)::numeric, 2)
      ELSE 0
    END as planned_hours,
    CASE WHEN sd.id IS NOT NULL THEN true ELSE false END as is_sick,
    ags.project_id,
    ags.project_name
  FROM agent_schedules ags
  LEFT JOIN public.work_sessions wss ON ags.agent_id = wss.agent_id AND wss.date = p_date
  LEFT JOIN public.sick_days sd ON ags.agent_id = sd.agent_id AND sd.date = p_date
  ORDER BY ags.agent_name;
END;
$function$;