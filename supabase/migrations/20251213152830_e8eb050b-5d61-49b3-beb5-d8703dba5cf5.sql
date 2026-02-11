
CREATE OR REPLACE FUNCTION public.get_team_work_status(p_date date DEFAULT CURRENT_DATE)
 RETURNS TABLE(agent_id uuid, agent_name text, shift_type text, shift_start time without time zone, shift_end time without time zone, planned_hours numeric, is_day_off boolean, actual_start_time timestamp with time zone, actual_end_time timestamp with time zone, actual_hours numeric, status text, is_sick boolean, sick_reason text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET row_security TO 'off'
AS $function$
DECLARE
  v_teamleader_id uuid;
  v_day_of_week int;
BEGIN
  -- Get current teamleader ID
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
  WITH teamleader_agents AS (
    SELECT DISTINCT 
      pa.agent_id,
      u.name as agent_name
    FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users u ON pa.agent_id = u.id
    WHERE pt.teamleader_id = v_teamleader_id
  ),
  schedule_data AS (
    SELECT 
      ta.agent_id,
      ta.agent_name,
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
      ) as shift_start,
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
      ) as shift_end,
      ws.work_days,
      ws.day_off,
      -- Check if override says "frei" or if it's a regular day off
      CASE 
        WHEN so.shift_type ILIKE '%frei%' THEN true
        WHEN ws.work_days IS NOT NULL THEN NOT (v_day_of_week = ANY(ws.work_days))
        WHEN ws.day_off IS NOT NULL THEN v_day_of_week = ws.day_off
        ELSE false
      END as is_day_off
    FROM teamleader_agents ta
    LEFT JOIN public.weekly_schedules ws ON ta.agent_id = ws.agent_id
      AND ws.week_start <= p_date
      AND ws.week_start + INTERVAL '6 days' >= p_date
    LEFT JOIN public.shift_overrides so ON ta.agent_id = so.agent_id
      AND so.date = p_date
  ),
  combined_data AS (
    SELECT 
      sd.agent_id,
      sd.agent_name,
      -- Set shift_type to 'Frei' when it's a day off
      CASE 
        WHEN sd.is_day_off THEN 'Frei'
        ELSE COALESCE(sd.raw_shift_type, 'Nicht_geplant')
      END as shift_type,
      -- Set shift_start to NULL when it's a day off
      CASE 
        WHEN sd.is_day_off THEN NULL
        ELSE sd.shift_start
      END as shift_start,
      -- Set shift_end to NULL when it's a day off
      CASE 
        WHEN sd.is_day_off THEN NULL
        ELSE sd.shift_end
      END as shift_end,
      -- Calculate planned hours from final shift times
      CASE 
        WHEN sd.is_day_off THEN 0
        WHEN sd.shift_start IS NOT NULL AND sd.shift_end IS NOT NULL THEN
          ROUND((EXTRACT(EPOCH FROM (sd.shift_end - sd.shift_start)) / 3600.0 - 0.5)::numeric, 2)
        ELSE 0
      END as planned_hours,
      sd.is_day_off,
      wss.start_time as actual_start_time,
      wss.end_time as actual_end_time,
      COALESCE(wss.net_hours, 0) as actual_hours,
      COALESCE(wss.status, 'logged_out') as status,
      (sck.id IS NOT NULL) as is_sick,
      sck.reason as sick_reason
    FROM schedule_data sd
    LEFT JOIN public.work_sessions wss ON sd.agent_id = wss.agent_id AND wss.date = p_date
    LEFT JOIN public.sick_days sck ON sd.agent_id = sck.agent_id AND sck.date = p_date
  )
  SELECT 
    cd.agent_id,
    cd.agent_name,
    cd.shift_type,
    cd.shift_start,
    cd.shift_end,
    cd.planned_hours,
    cd.is_day_off,
    cd.actual_start_time,
    cd.actual_end_time,
    cd.actual_hours,
    cd.status,
    cd.is_sick,
    cd.sick_reason
  FROM combined_data cd
  ORDER BY 
    CASE 
      WHEN cd.is_day_off THEN 99
      WHEN cd.is_sick THEN 98
      WHEN cd.shift_type = 'Frühschicht' THEN 1
      WHEN cd.shift_type = 'Frühschicht_2' THEN 1
      WHEN cd.shift_type = 'Frühschicht_Samstag' THEN 1
      WHEN cd.shift_type ILIKE '%früh%' THEN 1
      WHEN cd.shift_type = 'Mittelschicht' THEN 2
      WHEN cd.shift_type = 'Mittelschicht_2' THEN 2
      WHEN cd.shift_type ILIKE '%mittel%' THEN 2
      WHEN cd.shift_type = 'Spätschicht' THEN 3
      WHEN cd.shift_type = 'Spätschicht_2' THEN 3
      WHEN cd.shift_type = 'Spätschicht_Samstag' THEN 3
      WHEN cd.shift_type ILIKE '%spät%' THEN 3
      WHEN cd.shift_type ILIKE '%teilzeit%' THEN 4
      WHEN cd.shift_type ILIKE '%nacht%' THEN 5
      WHEN cd.shift_type ILIKE '%wochenende%' THEN 6
      ELSE 50
    END,
    cd.shift_start NULLS LAST,
    cd.agent_name;
END;
$function$;
