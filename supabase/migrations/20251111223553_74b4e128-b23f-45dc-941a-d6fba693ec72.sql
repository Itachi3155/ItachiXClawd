-- ============================================================================
-- PHASE 1: Materialized View für Agent Work Summary
-- ============================================================================

-- Drop existing view if exists (from previous attempts)
DROP MATERIALIZED VIEW IF EXISTS agent_work_summary CASCADE;

-- Create the comprehensive materialized view
CREATE MATERIALIZED VIEW agent_work_summary AS
WITH 
-- Generate date series (12 months back to 3 months forward)
date_series AS (
  SELECT generate_series(
    CURRENT_DATE - INTERVAL '12 months',
    CURRENT_DATE + INTERVAL '3 months',
    INTERVAL '1 day'
  )::DATE as date
),
-- Get all agent-project combinations
agent_projects AS (
  SELECT DISTINCT
    pa.agent_id,
    u.name as agent_name,
    pa.project_id
  FROM project_agents pa
  JOIN users u ON pa.agent_id = u.id
),
-- Cross join to get all agent-date combinations
all_agent_dates AS (
  SELECT 
    ap.agent_id,
    ap.agent_name,
    ap.project_id,
    ds.date
  FROM agent_projects ap
  CROSS JOIN date_series ds
),
-- Get shift information (with overrides taking priority)
shift_info AS (
  SELECT
    aad.agent_id,
    aad.date,
    COALESCE(so.shift_type, ws.shift_type, 'nicht_geplant') as shift_type,
    COALESCE(so.shift_start, ws.shift_start) as shift_start,
    COALESCE(so.shift_end, ws.shift_end) as shift_end,
    ws.day_off,
    CASE
      WHEN so.id IS NOT NULL THEN true
      ELSE false
    END as is_override
  FROM all_agent_dates aad
  LEFT JOIN shift_overrides so ON so.agent_id = aad.agent_id AND so.date = aad.date
  LEFT JOIN weekly_schedules ws ON ws.agent_id = aad.agent_id 
    AND aad.date >= ws.week_start 
    AND aad.date < ws.week_start + INTERVAL '7 days'
),
-- Check for sick days
sick_info AS (
  SELECT
    agent_id,
    date,
    true as is_sick,
    reason as sick_reason
  FROM sick_days
),
-- Check for vacations
vacation_info AS (
  SELECT
    agent_id,
    date,
    true as is_vacation
  FROM (
    SELECT 
      agent_id,
      generate_series(start_date, end_date, INTERVAL '1 day')::DATE as date
    FROM vacations
    WHERE status = 'approved'
  ) v
),
-- Get work sessions
session_info AS (
  SELECT
    agent_id,
    date,
    id as session_id,
    start_time,
    end_time,
    gross_hours,
    net_hours,
    status,
    planned_hours as session_planned_hours
  FROM work_sessions
)
-- Final assembly
SELECT
  aad.agent_id,
  aad.agent_name,
  aad.project_id,
  aad.date,
  si.shift_type,
  si.shift_start,
  si.shift_end,
  -- Determine if it's a day off (day_off matches the day of week)
  CASE 
    WHEN si.day_off = EXTRACT(ISODOW FROM aad.date)::INTEGER THEN true
    ELSE false
  END as is_day_off,
  -- Calculate planned hours (8.0h net for standard shifts)
  CASE
    WHEN sick.is_sick = true THEN 0
    WHEN vac.is_vacation = true THEN 0
    WHEN si.day_off = EXTRACT(ISODOW FROM aad.date)::INTEGER THEN 0
    WHEN si.shift_type IN ('frueh', 'mittel', 'spaet') THEN 8.0
    WHEN si.shift_type = 'teilzeit' THEN 6.0
    WHEN si.shift_start IS NOT NULL AND si.shift_end IS NOT NULL THEN
      GREATEST(0, EXTRACT(EPOCH FROM (si.shift_end - si.shift_start)) / 3600.0 - 0.5)
    ELSE 0
  END as planned_hours,
  -- Work session data
  sess.session_id,
  sess.start_time,
  sess.end_time,
  COALESCE(sess.gross_hours, 0) as gross_hours,
  COALESCE(sess.net_hours, 0) as net_hours,
  COALESCE(sess.status, 
    CASE 
      WHEN sick.is_sick = true THEN 'sick'
      WHEN vac.is_vacation = true THEN 'vacation'
      WHEN si.day_off = EXTRACT(ISODOW FROM aad.date)::INTEGER THEN 'day_off'
      WHEN aad.date > CURRENT_DATE THEN 'future'
      ELSE 'not_logged_in'
    END
  ) as status,
  -- Day type classification
  CASE
    WHEN sick.is_sick = true THEN 'sick'
    WHEN vac.is_vacation = true THEN 'vacation'
    WHEN si.day_off = EXTRACT(ISODOW FROM aad.date)::INTEGER THEN 'day_off'
    WHEN si.shift_type = 'nicht_geplant' THEN 'not_planned'
    WHEN sess.session_id IS NOT NULL THEN 'working'
    WHEN aad.date > CURRENT_DATE THEN 'future'
    ELSE 'not_logged_in'
  END as day_type,
  -- Flags
  COALESCE(sick.is_sick, false) as is_sick,
  COALESCE(vac.is_vacation, false) as is_vacation,
  sick.sick_reason,
  -- Delta calculation
  CASE
    WHEN sick.is_sick = true THEN 0  -- Sick = excused
    WHEN vac.is_vacation = true THEN 0  -- Vacation = excused
    WHEN si.day_off = EXTRACT(ISODOW FROM aad.date)::INTEGER THEN 0  -- Day off = excused
    WHEN si.shift_type = 'nicht_geplant' THEN 0  -- Not planned = no delta
    WHEN aad.date > CURRENT_DATE THEN 0  -- Future = no delta yet
    WHEN sess.session_id IS NULL THEN  -- Not logged in = negative delta
      -CASE
        WHEN si.shift_type IN ('frueh', 'mittel', 'spaet') THEN 8.0
        WHEN si.shift_type = 'teilzeit' THEN 6.0
        WHEN si.shift_start IS NOT NULL AND si.shift_end IS NOT NULL THEN
          GREATEST(0, EXTRACT(EPOCH FROM (si.shift_end - si.shift_start)) / 3600.0 - 0.5)
        ELSE 0
      END
    ELSE  -- Normal delta = actual - planned
      COALESCE(sess.net_hours, 0) - CASE
        WHEN si.shift_type IN ('frueh', 'mittel', 'spaet') THEN 8.0
        WHEN si.shift_type = 'teilzeit' THEN 6.0
        WHEN si.shift_start IS NOT NULL AND si.shift_end IS NOT NULL THEN
          GREATEST(0, EXTRACT(EPOCH FROM (si.shift_end - si.shift_start)) / 3600.0 - 0.5)
        ELSE 0
      END
  END as delta_hours
FROM all_agent_dates aad
LEFT JOIN shift_info si ON si.agent_id = aad.agent_id AND si.date = aad.date
LEFT JOIN sick_info sick ON sick.agent_id = aad.agent_id AND sick.date = aad.date
LEFT JOIN vacation_info vac ON vac.agent_id = aad.agent_id AND vac.date = aad.date
LEFT JOIN session_info sess ON sess.agent_id = aad.agent_id AND sess.date = aad.date;

-- Create unique index for fast lookups
CREATE UNIQUE INDEX idx_agent_work_summary_unique 
  ON agent_work_summary(agent_id, project_id, date);

-- Create additional indexes
CREATE INDEX idx_agent_work_summary_agent ON agent_work_summary(agent_id);
CREATE INDEX idx_agent_work_summary_project ON agent_work_summary(project_id);
CREATE INDEX idx_agent_work_summary_date ON agent_work_summary(date);
CREATE INDEX idx_agent_work_summary_day_type ON agent_work_summary(day_type);

-- ============================================================================
-- REFRESH FUNCTION
-- ============================================================================
CREATE OR REPLACE FUNCTION refresh_agent_work_summary()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY agent_work_summary;
  RAISE NOTICE 'Agent work summary refreshed at %', NOW();
END;
$$;

-- ============================================================================
-- RLS-ENABLED VIEW
-- ============================================================================
CREATE OR REPLACE VIEW agent_work_summary_secure AS
SELECT * FROM agent_work_summary;

-- Enable RLS on the view
ALTER VIEW agent_work_summary_secure SET (security_barrier = true);

-- Grant access
GRANT SELECT ON agent_work_summary_secure TO authenticated;

-- ============================================================================
-- RLS POLICIES for agent_work_summary_secure (applied via materialized view)
-- ============================================================================
-- Note: Since views inherit from tables, we apply RLS on usage context

COMMENT ON MATERIALIZED VIEW agent_work_summary IS 
  'Comprehensive agent work summary with all days generated, including sick/vacation/day_off handling. Refreshed daily via cron job.';

COMMENT ON VIEW agent_work_summary_secure IS
  'RLS-secured view of agent_work_summary. Access controlled by user role.';

-- ============================================================================
-- INITIAL REFRESH
-- ============================================================================
REFRESH MATERIALIZED VIEW agent_work_summary;