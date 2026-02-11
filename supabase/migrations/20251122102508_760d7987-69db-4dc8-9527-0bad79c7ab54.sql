-- Fix: Korrigiere shift_bounds Berechnung in get_agent_distribution_status
-- Problem: earliest_shift und latest_shift wurden aus gefilterten agent_schedules berechnet
-- Lösung: Berechne Bounds aus ALLEN Schichten des Projekts (vor Filterung)

CREATE OR REPLACE FUNCTION public.get_agent_distribution_status(p_project_id uuid, p_date date)
 RETURNS TABLE(hour text, agents_working integer, total_agents integer, distribution_percent numeric, earliest_shift time without time zone, latest_shift time without time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_day_of_week INTEGER;
BEGIN
  -- Get day of week (1=Monday, 7=Sunday)
  v_day_of_week := CASE 
    WHEN EXTRACT(DOW FROM p_date) = 0 THEN 7 
    ELSE EXTRACT(DOW FROM p_date)::INTEGER 
  END;

  -- Exclude Sundays completely
  IF v_day_of_week = 7 THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH project_agent_ids AS (
    SELECT agent_id 
    FROM project_agents 
    WHERE project_id = p_project_id
  ),
  
  week_start_date AS (
    SELECT (p_date - (v_day_of_week - 1))::DATE AS week_start
  ),
  
  -- NEU: Berechne shift_bounds aus ALLEN Schichten (vor work_days/day_off Filterung)
  shift_bounds AS (
    SELECT 
      COALESCE(
        LEAST(
          MIN(ws.shift_start),
          MIN(so.shift_start)
        ), 
        '08:00'::TIME
      ) AS earliest_shift,
      COALESCE(
        GREATEST(
          MAX(ws.shift_end),
          MAX(so.shift_end)
        ), 
        '20:00'::TIME
      ) AS latest_shift
    FROM project_agent_ids pa
    LEFT JOIN weekly_schedules ws ON ws.agent_id = pa.agent_id
    LEFT JOIN shift_overrides so ON so.agent_id = pa.agent_id AND so.date = p_date
    WHERE (ws.shift_start IS NOT NULL OR so.shift_start IS NOT NULL)
  ),
  
  agent_schedules AS (
    SELECT 
      pa.agent_id,
      COALESCE(so.shift_start, ws.shift_start) AS shift_start,
      COALESCE(so.shift_end, ws.shift_end) AS shift_end,
      COALESCE(so.shift_type, ws.shift_type) AS shift_type
    FROM project_agent_ids pa
    LEFT JOIN weekly_schedules ws ON 
      ws.agent_id = pa.agent_id 
      AND ws.week_start = (SELECT week_start FROM week_start_date)
      AND v_day_of_week = ANY(ws.work_days)
      AND v_day_of_week != ws.day_off
    LEFT JOIN shift_overrides so ON 
      so.agent_id = pa.agent_id 
      AND so.date = p_date
    LEFT JOIN sick_days sd ON 
      sd.agent_id = pa.agent_id 
      AND sd.date = p_date
    WHERE 
      sd.id IS NULL
      AND COALESCE(so.shift_type, ws.shift_type) NOT IN ('Frei', 'Krank', 'Urlaub')
      AND COALESCE(so.shift_start, ws.shift_start) IS NOT NULL
      AND COALESCE(so.shift_end, ws.shift_end) IS NOT NULL
  ),
  
  hourly_slots AS (
    SELECT 
      (slot_time::time) AS slot_time
    FROM shift_bounds sb,
    LATERAL generate_series(
      (p_date + sb.earliest_shift)::timestamp,
      (p_date + sb.latest_shift)::timestamp,
      INTERVAL '30 minutes'
    ) AS slot_time
  ),
  
  slot_coverage AS (
    SELECT 
      hs.slot_time,
      COUNT(DISTINCT asch.agent_id) AS agents_in_slot
    FROM hourly_slots hs
    LEFT JOIN agent_schedules asch ON 
      hs.slot_time >= COALESCE(asch.shift_start, '00:00'::TIME)
      AND hs.slot_time <= COALESCE(asch.shift_end, '23:59'::TIME)
    GROUP BY hs.slot_time
  ),
  
  -- Count only agents that are scheduled to work on this day
  total_count AS (
    SELECT COUNT(DISTINCT agent_id) AS total_agents
    FROM agent_schedules
  )

  SELECT 
    sc.slot_time::TEXT AS hour,
    sc.agents_in_slot::INTEGER AS agents_working,
    tc.total_agents::INTEGER,
    CASE 
      WHEN tc.total_agents > 0 
      THEN ROUND((sc.agents_in_slot::NUMERIC / tc.total_agents::NUMERIC) * 100, 1)
      ELSE 0 
    END AS distribution_percent,
    sb.earliest_shift,
    sb.latest_shift
  FROM slot_coverage sc
  CROSS JOIN total_count tc
  CROSS JOIN shift_bounds sb
  ORDER BY sc.slot_time;
END;
$function$;