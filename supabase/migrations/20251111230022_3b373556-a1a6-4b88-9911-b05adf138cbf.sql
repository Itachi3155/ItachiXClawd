-- Drop existing materialized view and recreate with fixes
DROP MATERIALIZED VIEW IF EXISTS public.agent_work_summary CASCADE;

-- Create improved agent_work_summary with shift-type normalization
CREATE MATERIALIZED VIEW public.agent_work_summary AS
WITH RECURSIVE date_series AS (
  SELECT 
    CURRENT_DATE - INTERVAL '90 days' AS date
  UNION ALL
  SELECT 
    date + INTERVAL '1 day'
  FROM date_series
  WHERE date < CURRENT_DATE + INTERVAL '30 days'
),
agent_dates AS (
  SELECT 
    u.id as agent_id,
    ds.date
  FROM public.users u
  CROSS JOIN date_series ds
  WHERE u.role = 'AGENT'
),
schedule_data AS (
  SELECT 
    ad.agent_id,
    ad.date,
    ws.shift_type as raw_shift_type,
    -- Normalize shift types: "Frühschicht" → "frueh", etc.
    CASE 
      WHEN ws.shift_type ILIKE '%früh%' OR ws.shift_type ILIKE '%frueh%' THEN 'frueh'
      WHEN ws.shift_type ILIKE '%mittel%' THEN 'mittel'
      WHEN ws.shift_type ILIKE '%spät%' OR ws.shift_type ILIKE '%spaet%' THEN 'spaet'
      WHEN ws.shift_type ILIKE '%teilzeit%' THEN 'teilzeit'
      WHEN ws.shift_type ILIKE '%frei%' THEN 'frei'
      ELSE COALESCE(ws.shift_type, 'nicht_geplant')
    END as shift_type,
    ws.shift_start,
    ws.shift_end,
    -- Check if it's the agent's day off (Sunday = 7 in ISODOW)
    CASE 
      WHEN EXTRACT(ISODOW FROM ad.date) = 7 THEN true
      WHEN ws.shift_type ILIKE '%frei%' THEN true
      ELSE false
    END as is_day_off
  FROM agent_dates ad
  LEFT JOIN public.weekly_schedules ws 
    ON ad.agent_id = ws.agent_id
    AND ad.date >= ws.week_start
    AND ad.date < ws.week_start + INTERVAL '7 days'
),
override_data AS (
  SELECT 
    sd.*,
    so.shift_type as override_shift_type,
    so.shift_start as override_shift_start,
    so.shift_end as override_shift_end,
    CASE 
      WHEN so.shift_type ILIKE '%frei%' THEN true
      ELSE sd.is_day_off
    END as final_is_day_off
  FROM schedule_data sd
  LEFT JOIN public.shift_overrides so 
    ON sd.agent_id = so.agent_id 
    AND sd.date = so.date
)
SELECT 
  od.agent_id,
  od.date,
  -- Use override shift type if available, otherwise normalized shift type
  COALESCE(
    CASE 
      WHEN od.override_shift_type ILIKE '%früh%' OR od.override_shift_type ILIKE '%frueh%' THEN 'frueh'
      WHEN od.override_shift_type ILIKE '%mittel%' THEN 'mittel'
      WHEN od.override_shift_type ILIKE '%spät%' OR od.override_shift_type ILIKE '%spaet%' THEN 'spaet'
      WHEN od.override_shift_type ILIKE '%teilzeit%' THEN 'teilzeit'
      WHEN od.override_shift_type ILIKE '%frei%' THEN 'frei'
      ELSE od.override_shift_type
    END,
    od.shift_type
  ) as shift_type,
  COALESCE(od.override_shift_start, od.shift_start) as shift_start,
  COALESCE(od.override_shift_end, od.shift_end) as shift_end,
  -- Calculate planned_hours based on normalized shift type
  CASE 
    WHEN od.final_is_day_off THEN 0
    WHEN COALESCE(od.override_shift_type, od.shift_type) IN ('frueh', 'mittel', 'spaet') 
      OR COALESCE(od.override_shift_type, od.raw_shift_type) ILIKE '%früh%'
      OR COALESCE(od.override_shift_type, od.raw_shift_type) ILIKE '%mittel%'
      OR COALESCE(od.override_shift_type, od.raw_shift_type) ILIKE '%spät%'
    THEN 8.0
    WHEN COALESCE(od.override_shift_type, od.shift_type) = 'teilzeit' 
      OR COALESCE(od.override_shift_type, od.raw_shift_type) ILIKE '%teilzeit%'
    THEN 6.0
    WHEN COALESCE(od.override_shift_type, od.shift_type) = 'nicht_geplant' THEN 0
    ELSE 8.0
  END as planned_hours,
  CASE 
    WHEN od.final_is_day_off THEN 'frei'
    ELSE 'work'
  END as day_type
FROM override_data od;

-- Create index for performance
CREATE UNIQUE INDEX idx_agent_work_summary_unique ON public.agent_work_summary(agent_id, date);
CREATE INDEX idx_agent_work_summary_date ON public.agent_work_summary(date);
CREATE INDEX idx_agent_work_summary_agent ON public.agent_work_summary(agent_id);

-- Update get_team_work_status to filter out days off
CREATE OR REPLACE FUNCTION public.get_team_work_status(p_date date)
RETURNS TABLE(
  agent_id uuid,
  agent_name text,
  shift_type text,
  shift_start time,
  shift_end time,
  planned_hours numeric,
  is_day_off boolean,
  actual_start_time timestamptz,
  actual_end_time timestamptz,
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
    SELECT 'frueh'::text as shift_type, 1 as priority
    UNION ALL SELECT 'mittel', 2
    UNION ALL SELECT 'spaet', 3
    UNION ALL SELECT 'teilzeit', 4
    UNION ALL SELECT 'nicht_geplant', 5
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
    COALESCE(ws.status, 'not_logged_in') as status,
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
  -- CRITICAL FIX: Filter out days off (including Sundays)
  WHERE aws.day_type != 'frei' OR aws.day_type IS NULL OR sd.id IS NOT NULL
  ORDER BY 
    COALESCE(sp.priority, 999),
    ta.agent_name;
END;
$function$;