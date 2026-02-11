-- Fix agent_work_summary to correctly use work_days array from weekly_schedules
DROP MATERIALIZED VIEW IF EXISTS public.agent_work_summary CASCADE;

CREATE MATERIALIZED VIEW public.agent_work_summary AS
WITH RECURSIVE date_series AS (
  SELECT 
    generate_series(
      CURRENT_DATE - INTERVAL '90 days',
      CURRENT_DATE + INTERVAL '90 days',
      INTERVAL '1 day'
    )::date AS date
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
    COALESCE(ws.shift_type, 'Nicht_geplant') as shift_type,
    ws.shift_start,
    ws.shift_end,
    ws.day_off,
    ws.work_days,
    CASE 
      -- Kein Schedule vorhanden → Frei
      WHEN ws.shift_type IS NULL THEN true
      -- Explizit als frei markiert
      WHEN ws.shift_type ILIKE '%frei%' THEN true
      WHEN ws.shift_type = 'Nicht_geplant' THEN true
      
      -- Prüfe work_days Array (bevorzugt)
      WHEN ws.work_days IS NOT NULL 
           AND NOT (EXTRACT(ISODOW FROM ad.date)::INTEGER = ANY(ws.work_days)) 
           THEN true
      
      -- Fallback: day_off check (wenn work_days leer ist)
      WHEN ws.work_days IS NULL 
           AND ws.day_off = EXTRACT(ISODOW FROM ad.date)::INTEGER 
           THEN true
      
      -- Ansonsten: Arbeitstag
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
    sd.agent_id,
    sd.date,
    COALESCE(so.shift_type, sd.shift_type) as shift_type,
    COALESCE(so.shift_start, sd.shift_start) as shift_start,
    COALESCE(so.shift_end, sd.shift_end) as shift_end,
    CASE 
      WHEN so.id IS NOT NULL THEN 
        CASE 
          WHEN so.shift_type ILIKE '%frei%' THEN true
          ELSE false
        END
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
  od.shift_type,
  od.shift_start,
  od.shift_end,
  od.final_is_day_off as is_day_off,
  CASE 
    WHEN od.final_is_day_off THEN 0
    WHEN od.shift_type IN ('Frühschicht', 'Mittelschicht', 'Spätschicht', 'Wochenende', 'Wochenende_Früh', 'Wochenende_Spät') THEN 8.5
    WHEN od.shift_type ILIKE 'Teilzeit%' THEN 6.0
    ELSE 0
  END as planned_hours,
  COALESCE(ws.net_hours, 0) as actual_hours,
  COALESCE(ws.delta_hours, 0) as delta_hours,
  CASE 
    WHEN od.final_is_day_off THEN 'frei'
    ELSE 'work'
  END as day_type,
  (sd.id IS NOT NULL) as is_sick,
  (v.id IS NOT NULL) as is_vacation
FROM override_data od
LEFT JOIN public.work_sessions ws 
  ON od.agent_id = ws.agent_id 
  AND od.date = ws.date
LEFT JOIN public.sick_days sd 
  ON od.agent_id = sd.agent_id 
  AND od.date = sd.date
LEFT JOIN public.vacations v 
  ON od.agent_id = v.agent_id 
  AND od.date >= v.start_date 
  AND od.date <= v.end_date
  AND v.status = 'approved';

CREATE UNIQUE INDEX idx_agent_work_summary_agent_date 
  ON public.agent_work_summary (agent_id, date);

CREATE INDEX idx_agent_work_summary_date 
  ON public.agent_work_summary (date);

CREATE INDEX idx_agent_work_summary_day_type 
  ON public.agent_work_summary (day_type);

CREATE INDEX idx_agent_work_summary_shift_type 
  ON public.agent_work_summary (shift_type);

REFRESH MATERIALIZED VIEW CONCURRENTLY public.agent_work_summary;