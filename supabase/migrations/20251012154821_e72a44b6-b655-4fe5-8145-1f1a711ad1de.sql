-- Step 1: Create missing weekly_schedules for agents who worked before 2025-10-06
-- but don't have schedules for those weeks
INSERT INTO weekly_schedules (
  agent_id,
  week_start,
  shift_type,
  shift_start,
  shift_end,
  break_start,
  break_end,
  day_off,
  work_days,
  created_by
)
SELECT DISTINCT
  ws.agent_id,
  date_trunc('week', ws.date)::date as week_start,
  'frueh' as shift_type, -- Default early shift
  '08:00'::time as shift_start,
  '16:30'::time as shift_end,
  '12:00'::time as break_start,
  '12:30'::time as break_end,
  6 as day_off, -- Saturday off (6 = Saturday, constraint allows 1-6)
  ARRAY[1,2,3,4,5]::integer[] as work_days, -- Monday to Friday
  (SELECT id FROM users WHERE role = 'WMF' LIMIT 1) as created_by
FROM work_sessions ws
WHERE ws.date < '2025-10-06'
  AND NOT EXISTS (
    SELECT 1 
    FROM weekly_schedules wsch
    WHERE wsch.agent_id = ws.agent_id
      AND ws.date >= wsch.week_start
      AND ws.date < wsch.week_start + INTERVAL '7 days'
  )
GROUP BY ws.agent_id, date_trunc('week', ws.date)::date
ORDER BY week_start;

-- Step 2: Trigger recalculation of all work sessions with end_time
-- by updating their timestamp (this will trigger calculate_work_hours())
UPDATE work_sessions
SET updated_at = now()
WHERE end_time IS NOT NULL
  AND (gross_hours = 0 OR net_hours = 0 OR gross_hours IS NULL OR net_hours IS NULL);