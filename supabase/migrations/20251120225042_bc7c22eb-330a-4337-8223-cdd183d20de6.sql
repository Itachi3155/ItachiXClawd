-- RPC function to get shift coverage based on weekly_schedules and shift_overrides
CREATE OR REPLACE FUNCTION get_weekly_schedule_coverage_status(
  p_project_id UUID,
  p_date DATE
)
RETURNS TABLE (
  shift_id TEXT,
  start_time TIME,
  end_time TIME,
  required_agents INTEGER,
  assigned_agents INTEGER,
  available_agents INTEGER,
  coverage_percent NUMERIC,
  status TEXT
) AS $$
DECLARE
  v_day_of_week INTEGER;
BEGIN
  -- Get day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  v_day_of_week := EXTRACT(DOW FROM p_date);
  
  RETURN QUERY
  WITH 
  -- Get all agents assigned to the project
  project_agents_list AS (
    SELECT pa.agent_id
    FROM project_agents pa
    WHERE pa.project_id = p_project_id
  ),
  
  -- Get agent schedules for this day (considering work_days and day_off)
  agent_schedules AS (
    SELECT 
      ws.agent_id,
      COALESCE(so.shift_start, ws.shift_start) as shift_start,
      COALESCE(so.shift_end, ws.shift_end) as shift_end,
      COALESCE(so.shift_type, ws.shift_type) as shift_type
    FROM weekly_schedules ws
    INNER JOIN project_agents_list pal ON ws.agent_id = pal.agent_id
    LEFT JOIN shift_overrides so ON so.agent_id = ws.agent_id AND so.date = p_date
    WHERE ws.week_start <= p_date 
      AND ws.week_start > p_date - INTERVAL '7 days'
      AND (
        -- Check if this day is in work_days array OR not a day_off
        (ws.work_days IS NOT NULL AND v_day_of_week = ANY(ws.work_days))
        OR (ws.work_days IS NULL AND v_day_of_week != ws.day_off)
      )
      -- Exclude sick days
      AND NOT EXISTS (
        SELECT 1 FROM sick_days sd 
        WHERE sd.agent_id = ws.agent_id AND sd.date = p_date
      )
      -- Exclude vacations
      AND NOT EXISTS (
        SELECT 1 FROM vacations v 
        WHERE v.agent_id = ws.agent_id 
          AND v.status = 'approved'
          AND p_date BETWEEN v.start_date AND v.end_date
      )
  ),
  
  -- Get peak time definitions or generate hourly slots
  time_slots AS (
    SELECT 
      ptd.id::TEXT as slot_id,
      ptd.time_start,
      ptd.time_end,
      ptd.required_agents
    FROM peak_time_definitions ptd
    WHERE ptd.project_id = p_project_id
      AND ptd.active = true
      AND v_day_of_week = ANY(ptd.applies_to_days)
    
    UNION ALL
    
    -- If no peak times defined, generate hourly slots from 00:00 to 23:00
    SELECT 
      'hour_' || LPAD(h::TEXT, 2, '0') as slot_id,
      (h || ':00:00')::TIME as time_start,
      ((h + 1) || ':00:00')::TIME as time_end,
      GREATEST(1, (SELECT COUNT(*)::INTEGER / 24 FROM agent_schedules)) as required_agents
    FROM generate_series(0, 23) h
    WHERE NOT EXISTS (
      SELECT 1 FROM peak_time_definitions ptd
      WHERE ptd.project_id = p_project_id AND ptd.active = true
    )
  ),
  
  -- Count agents working during each time slot
  slot_coverage AS (
    SELECT 
      ts.slot_id,
      ts.time_start,
      ts.time_end,
      ts.required_agents,
      COUNT(DISTINCT ags.agent_id)::INTEGER as assigned_agents
    FROM time_slots ts
    LEFT JOIN agent_schedules ags ON (
      -- Agent shift overlaps with time slot
      ags.shift_start < ts.time_end AND ags.shift_end > ts.time_start
    )
    GROUP BY ts.slot_id, ts.time_start, ts.time_end, ts.required_agents
  )
  
  SELECT 
    sc.slot_id as shift_id,
    sc.time_start,
    sc.time_end,
    sc.required_agents,
    sc.assigned_agents,
    sc.assigned_agents as available_agents, -- Same as assigned for this model
    CASE 
      WHEN sc.required_agents > 0 THEN ROUND((sc.assigned_agents::NUMERIC / sc.required_agents::NUMERIC) * 100, 1)
      ELSE 0
    END as coverage_percent,
    CASE
      WHEN sc.assigned_agents >= sc.required_agents THEN 'full'
      WHEN sc.assigned_agents >= (sc.required_agents * 0.7) THEN 'partial'
      WHEN sc.assigned_agents > 0 THEN 'critical'
      ELSE 'empty'
    END as status
  FROM slot_coverage sc
  ORDER BY sc.time_start;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;