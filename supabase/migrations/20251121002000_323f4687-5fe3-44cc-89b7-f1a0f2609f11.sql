-- Update get_agent_distribution_status to use 30-minute intervals
DROP FUNCTION IF EXISTS public.get_agent_distribution_status(uuid, date);

CREATE OR REPLACE FUNCTION public.get_agent_distribution_status(
  p_project_id UUID,
  p_date DATE
)
RETURNS TABLE(
  hour TEXT,
  agents_working BIGINT,
  total_agents BIGINT,
  distribution_percent NUMERIC,
  earliest_shift TIME,
  latest_shift TIME
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_day_of_week INTEGER;
BEGIN
  v_day_of_week := EXTRACT(ISODOW FROM p_date);

  RETURN QUERY
  WITH project_agents AS (
    SELECT DISTINCT pa.agent_id
    FROM project_agents pa
    WHERE pa.project_id = p_project_id
  ),
  agent_schedules AS (
    SELECT 
      pal.agent_id,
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
      ) as shift_end
    FROM project_agents pal
    LEFT JOIN shift_overrides sov ON pal.agent_id = sov.agent_id AND sov.date = p_date
    LEFT JOIN weekly_schedules ws ON pal.agent_id = ws.agent_id
      AND p_date >= ws.week_start
      AND p_date < ws.week_start + INTERVAL '7 days'
      AND (
        (ws.work_days IS NOT NULL AND v_day_of_week = ANY(ws.work_days))
        OR (ws.work_days IS NULL AND v_day_of_week != ws.day_off)
      )
    WHERE NOT EXISTS (
      SELECT 1 FROM sick_days sd 
      WHERE sd.agent_id = pal.agent_id AND sd.date = p_date
    )
    AND NOT EXISTS (
      SELECT 1 FROM vacations v 
      WHERE v.agent_id = pal.agent_id 
        AND v.status = 'approved'
        AND p_date BETWEEN v.start_date AND v.end_date
    )
    AND (
      sov.shift_start IS NOT NULL 
      OR ws.shift_start IS NOT NULL 
      OR ws.shift_type IN ('frueh', 'mittel', 'spaet')
    )
  ),
  half_hourly_slots AS (
    SELECT 
      generate_series(
        '00:00'::TIME,
        '23:30'::TIME,
        INTERVAL '30 minutes'
      )::TIME as slot_time
  ),
  half_hourly_coverage AS (
    SELECT 
      hs.slot_time,
      COUNT(DISTINCT ags.agent_id) as agents_working,
      (SELECT COUNT(*) FROM project_agents WHERE project_id = p_project_id) as total_agents,
      MIN(ags.shift_start) as earliest_shift,
      MAX(ags.shift_end) as latest_shift
    FROM half_hourly_slots hs
    LEFT JOIN agent_schedules ags ON (
      ags.shift_start <= hs.slot_time AND 
      ags.shift_end > hs.slot_time
    )
    GROUP BY hs.slot_time
  )
  SELECT 
    TO_CHAR(hc.slot_time, 'HH24:MI') as hour,
    hc.agents_working,
    hc.total_agents,
    CASE 
      WHEN hc.total_agents > 0 
      THEN ROUND((hc.agents_working::NUMERIC / hc.total_agents::NUMERIC) * 100, 1)
      ELSE 0
    END as distribution_percent,
    hc.earliest_shift,
    hc.latest_shift
  FROM half_hourly_coverage hc
  ORDER BY hc.slot_time;
END;
$$;