-- Replace get_team_work_status to use agent_work_summary materialized view
-- This fixes: DOW vs ISODOW, shift_overrides, correct planned_hours (8.0h net), and uses actual work_sessions

CREATE OR REPLACE FUNCTION public.get_team_work_status(p_date date)
RETURNS TABLE(
  agent_id uuid,
  agent_name text,
  shift_type text,
  shift_start time without time zone,
  shift_end time without time zone,
  planned_hours numeric,
  is_day_off boolean,
  actual_start_time timestamp with time zone,
  actual_end_time timestamp with time zone,
  actual_hours numeric,
  status text,
  is_sick boolean,
  sick_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_teamleader_id uuid;
BEGIN
  -- Get current user's teamleader ID
  SELECT id INTO v_teamleader_id
  FROM public.users
  WHERE auth_user_id = auth.uid()
  AND role = 'TEAMLEADER';

  IF v_teamleader_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH teamleader_agents AS (
    -- Get all agents in teamleader's projects
    SELECT DISTINCT
      pa.agent_id,
      u.name as agent_name
    FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users u ON pa.agent_id = u.id
    WHERE pt.teamleader_id = v_teamleader_id
    AND u.role = 'AGENT'
  ),
  shift_priority AS (
    -- Define shift sorting order
    SELECT 'frueh'::text as shift_type, 1 as priority
    UNION ALL SELECT 'mittel', 2
    UNION ALL SELECT 'spaet', 3
    UNION ALL SELECT 'teilzeit', 4
    UNION ALL SELECT 'nicht_geplant', 5
    UNION ALL SELECT 'frei', 6
  )
  SELECT
    ta.agent_id,
    ta.agent_name,
    aws.shift_type,
    aws.shift_start,
    aws.shift_end,
    aws.planned_hours,
    (aws.day_type = 'frei') as is_day_off,
    ws.start_time as actual_start_time,
    ws.end_time as actual_end_time,
    COALESCE(ws.net_hours, 0) as actual_hours,
    COALESCE(ws.status, 'not_started') as status,
    (sd.id IS NOT NULL) as is_sick,
    sd.reason as sick_reason
  FROM teamleader_agents ta
  LEFT JOIN public.agent_work_summary aws 
    ON ta.agent_id = aws.agent_id 
    AND aws.date = p_date
  LEFT JOIN public.work_sessions ws 
    ON ta.agent_id = ws.agent_id 
    AND ws.date = p_date
  LEFT JOIN public.sick_days sd 
    ON ta.agent_id = sd.agent_id 
    AND sd.date = p_date
  LEFT JOIN shift_priority sp ON aws.shift_type = sp.shift_type
  ORDER BY 
    COALESCE(sp.priority, 999),
    ta.agent_name;
END;
$function$;