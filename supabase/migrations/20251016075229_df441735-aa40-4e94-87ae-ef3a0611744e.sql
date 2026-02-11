-- Setze planned_hours direkt für alle work_sessions basierend auf weekly_schedules
UPDATE work_sessions ws
SET planned_hours = CASE
  -- Montag = 1, Dienstag = 2, ..., Sonntag = 7 (ISO)
  -- Für weekly_schedules: Sonntag = 0, Montag = 1, ..., Samstag = 6
  WHEN EXISTS (
    SELECT 1 FROM weekly_schedules wsch
    WHERE wsch.agent_id = ws.agent_id
    AND ws.date >= wsch.week_start
    AND ws.date < wsch.week_start + INTERVAL '7 days'
    AND (
      CASE 
        WHEN EXTRACT(ISODOW FROM ws.date)::INTEGER = 7 THEN 0 
        ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER 
      END
    ) = ANY(wsch.work_days)
    AND (
      CASE 
        WHEN EXTRACT(ISODOW FROM ws.date)::INTEGER = 7 THEN 0 
        ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER 
      END
    ) != wsch.day_off
  ) THEN (
    SELECT CASE 
      WHEN wsch.shift_type = 'frueh' THEN 8.5
      WHEN wsch.shift_type = 'mittel' THEN 8.5
      WHEN wsch.shift_type = 'spaet' THEN 8.5
      WHEN wsch.shift_type = 'teilzeit' THEN 6.0
      WHEN wsch.shift_end IS NOT NULL AND wsch.shift_start IS NOT NULL THEN
        EXTRACT(EPOCH FROM (wsch.shift_end - wsch.shift_start)) / 3600.0
      ELSE 8.0
    END
    FROM weekly_schedules wsch
    WHERE wsch.agent_id = ws.agent_id
    AND ws.date >= wsch.week_start
    AND ws.date < wsch.week_start + INTERVAL '7 days'
    ORDER BY wsch.week_start DESC
    LIMIT 1
  )
  -- Fallback: 8.0 für Montag-Freitag ohne Schedule
  WHEN EXTRACT(ISODOW FROM ws.date)::INTEGER BETWEEN 1 AND 5 THEN 8.0
  ELSE 0
END,
delta_hours = net_hours - CASE
  WHEN EXISTS (
    SELECT 1 FROM weekly_schedules wsch
    WHERE wsch.agent_id = ws.agent_id
    AND ws.date >= wsch.week_start
    AND ws.date < wsch.week_start + INTERVAL '7 days'
    AND (
      CASE 
        WHEN EXTRACT(ISODOW FROM ws.date)::INTEGER = 7 THEN 0 
        ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER 
      END
    ) = ANY(wsch.work_days)
    AND (
      CASE 
        WHEN EXTRACT(ISODOW FROM ws.date)::INTEGER = 7 THEN 0 
        ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER 
      END
    ) != wsch.day_off
  ) THEN (
    SELECT CASE 
      WHEN wsch.shift_type = 'frueh' THEN 8.5
      WHEN wsch.shift_type = 'mittel' THEN 8.5
      WHEN wsch.shift_type = 'spaet' THEN 8.5
      WHEN wsch.shift_type = 'teilzeit' THEN 6.0
      WHEN wsch.shift_end IS NOT NULL AND wsch.shift_start IS NOT NULL THEN
        EXTRACT(EPOCH FROM (wsch.shift_end - wsch.shift_start)) / 3600.0
      ELSE 8.0
    END
    FROM weekly_schedules wsch
    WHERE wsch.agent_id = ws.agent_id
    AND ws.date >= wsch.week_start
    AND ws.date < wsch.week_start + INTERVAL '7 days'
    ORDER BY wsch.week_start DESC
    LIMIT 1
  )
  WHEN EXTRACT(ISODOW FROM ws.date)::INTEGER BETWEEN 1 AND 5 THEN 8.0
  ELSE 0
END
WHERE ws.date >= '2025-10-01';