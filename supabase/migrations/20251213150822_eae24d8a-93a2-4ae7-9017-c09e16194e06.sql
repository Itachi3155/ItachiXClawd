-- Drop existing function first
DROP FUNCTION IF EXISTS public.get_team_work_status(date);

-- Recreate with correct signature
CREATE OR REPLACE FUNCTION public.get_team_work_status(p_date date DEFAULT CURRENT_DATE)
RETURNS TABLE(
  agent_id uuid,
  agent_name text,
  shift_type text,
  shift_start time without time zone,
  shift_end time without time zone,
  planned_hours numeric,
  is_day_off boolean,
  is_sick boolean,
  sick_reason text,
  actual_start_time timestamp with time zone,
  actual_end_time timestamp with time zone,
  actual_hours numeric,
  status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
SET row_security TO 'off'
AS $$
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

  -- Get day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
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
      COALESCE(so.shift_type, ws.shift_type, 'nicht_geplant') as shift_type,
      COALESCE(so.shift_start, ws.shift_start,
        CASE ws.shift_type
          WHEN 'frueh' THEN '08:00'::time
          WHEN 'mittel' THEN '09:30'::time
          WHEN 'spaet' THEN '11:30'::time
          ELSE NULL
        END
      ) as shift_start,
      COALESCE(so.shift_end, ws.shift_end,
        CASE ws.shift_type
          WHEN 'frueh' THEN '16:30'::time
          WHEN 'mittel' THEN '18:00'::time
          WHEN 'spaet' THEN '20:00'::time
          ELSE NULL
        END
      ) as shift_end,
      ws.work_days,
      ws.day_off
    FROM teamleader_agents ta
    LEFT JOIN public.weekly_schedules ws ON ws.agent_id = ta.agent_id
      AND ws.week_start <= p_date
      AND ws.week_start + interval '6 days' >= p_date
    LEFT JOIN public.shift_overrides so ON so.agent_id = ta.agent_id AND so.date = p_date
  ),
  computed_data AS (
    SELECT 
      sd.agent_id,
      sd.agent_name,
      sd.shift_type,
      sd.shift_start,
      sd.shift_end,
      -- Check if day off based on work_days array or day_off field
      CASE 
        WHEN sd.work_days IS NOT NULL THEN NOT (v_day_of_week = ANY(sd.work_days))
        WHEN sd.day_off IS NOT NULL THEN v_day_of_week = sd.day_off
        ELSE false
      END as is_day_off,
      -- Calculate planned hours (shift duration minus 0.5h break)
      CASE 
        WHEN sd.shift_start IS NOT NULL AND sd.shift_end IS NOT NULL THEN
          ROUND((EXTRACT(EPOCH FROM (sd.shift_end - sd.shift_start)) / 3600 - 0.5)::numeric, 2)
        ELSE 0
      END as raw_planned_hours
    FROM schedule_data sd
  )
  SELECT 
    cd.agent_id,
    cd.agent_name,
    cd.shift_type,
    cd.shift_start,
    cd.shift_end,
    CASE WHEN cd.is_day_off THEN 0 ELSE cd.raw_planned_hours END as planned_hours,
    cd.is_day_off,
    CASE WHEN sd2.id IS NOT NULL THEN true ELSE false END as is_sick,
    sd2.reason as sick_reason,
    ws2.start_time as actual_start_time,
    ws2.end_time as actual_end_time,
    COALESCE(ws2.net_hours, 0) as actual_hours,
    COALESCE(ws2.status, 'logged_out') as status
  FROM computed_data cd
  LEFT JOIN public.sick_days sd2 ON sd2.agent_id = cd.agent_id AND sd2.date = p_date
  LEFT JOIN public.work_sessions ws2 ON ws2.agent_id = cd.agent_id AND ws2.date = p_date
  ORDER BY 
    -- Sort by shift priority: frueh (1), mittel (2), spaet (3), day_off last
    CASE 
      WHEN cd.is_day_off THEN 99
      WHEN cd.shift_type = 'frueh' THEN 1
      WHEN cd.shift_type = 'mittel' THEN 2
      WHEN cd.shift_type = 'spaet' THEN 3
      ELSE 50
    END,
    cd.agent_name;
END;
$$;