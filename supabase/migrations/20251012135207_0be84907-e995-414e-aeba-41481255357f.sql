-- Function: Get shift coverage status for a project on a specific date
CREATE OR REPLACE FUNCTION public.get_shift_coverage_status(
  p_project_id UUID,
  p_date DATE
)
RETURNS TABLE (
  shift_id UUID,
  start_time TIME,
  end_time TIME,
  required_agents INTEGER,
  assigned_agents BIGINT,
  available_agents BIGINT,
  coverage_percent NUMERIC,
  status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH shift_info AS (
    SELECT 
      sp.id,
      sp.start_time,
      sp.end_time,
      sp.required_agents,
      COUNT(DISTINCT sa.agent_id) as assigned_count
    FROM shift_plans sp
    LEFT JOIN shift_assignments sa ON sp.id = sa.shift_id
    WHERE sp.project_id = p_project_id
      AND sp.date = p_date
    GROUP BY sp.id, sp.start_time, sp.end_time, sp.required_agents
  ),
  available_count AS (
    SELECT 
      si.id as shift_id,
      COUNT(DISTINCT ws.agent_id) as available
    FROM shift_info si
    CROSS JOIN weekly_schedules ws
    JOIN project_agents pa ON ws.agent_id = pa.agent_id
    WHERE pa.project_id = p_project_id
      AND p_date >= ws.week_start
      AND p_date < ws.week_start + INTERVAL '7 days'
      AND EXTRACT(DOW FROM p_date)::INTEGER != ws.day_off
      AND NOT EXISTS (
        SELECT 1 FROM shift_assignments sa2
        JOIN shift_plans sp2 ON sa2.shift_id = sp2.id
        WHERE sa2.agent_id = ws.agent_id
          AND sp2.date = p_date
          AND sp2.id != si.id
      )
    GROUP BY si.id
  )
  SELECT 
    si.id,
    si.start_time,
    si.end_time,
    si.required_agents,
    si.assigned_count,
    COALESCE(ac.available, 0),
    CASE 
      WHEN si.required_agents > 0 THEN 
        ROUND((si.assigned_count::NUMERIC / si.required_agents::NUMERIC) * 100, 2)
      ELSE 0
    END as coverage_percent,
    CASE 
      WHEN si.assigned_count >= si.required_agents THEN 'full'
      WHEN si.assigned_count >= si.required_agents * 0.7 THEN 'partial'
      WHEN si.assigned_count > 0 THEN 'critical'
      ELSE 'empty'
    END as status
  FROM shift_info si
  LEFT JOIN available_count ac ON si.id = ac.shift_id
  ORDER BY si.start_time;
END;
$$;

-- Function: Auto-assign agents to shifts
CREATE OR REPLACE FUNCTION public.auto_assign_agents_to_shifts(
  p_project_id UUID,
  p_date DATE
)
RETURNS TABLE (
  assigned_count INTEGER,
  unassigned_count INTEGER,
  conflicts JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_assigned INTEGER := 0;
  v_unassigned INTEGER := 0;
  v_conflicts JSONB := '[]'::jsonb;
  v_shift RECORD;
  v_agent RECORD;
  v_needed INTEGER;
BEGIN
  -- Loop through all shifts for the day
  FOR v_shift IN 
    SELECT id, required_agents, start_time, end_time
    FROM shift_plans
    WHERE project_id = p_project_id
      AND date = p_date
    ORDER BY start_time
  LOOP
    -- Calculate how many agents are still needed
    SELECT v_shift.required_agents - COUNT(*)
    INTO v_needed
    FROM shift_assignments
    WHERE shift_id = v_shift.id;
    
    -- Only proceed if we need more agents
    IF v_needed > 0 THEN
      -- Find available agents for this shift
      FOR v_agent IN
        SELECT DISTINCT ws.agent_id, u.name
        FROM weekly_schedules ws
        JOIN project_agents pa ON ws.agent_id = pa.agent_id
        JOIN users u ON ws.agent_id = u.id
        WHERE pa.project_id = p_project_id
          AND p_date >= ws.week_start
          AND p_date < ws.week_start + INTERVAL '7 days'
          AND EXTRACT(DOW FROM p_date)::INTEGER != ws.day_off
          -- Not already assigned to this shift
          AND NOT EXISTS (
            SELECT 1 FROM shift_assignments
            WHERE shift_id = v_shift.id
              AND agent_id = ws.agent_id
          )
          -- Not assigned to overlapping shift
          AND NOT EXISTS (
            SELECT 1 FROM shift_assignments sa2
            JOIN shift_plans sp2 ON sa2.shift_id = sp2.id
            WHERE sa2.agent_id = ws.agent_id
              AND sp2.date = p_date
              AND sp2.start_time < v_shift.end_time
              AND sp2.end_time > v_shift.start_time
          )
        LIMIT v_needed
      LOOP
        -- Assign agent to shift
        BEGIN
          INSERT INTO shift_assignments (shift_id, agent_id, status)
          VALUES (v_shift.id, v_agent.agent_id, 'planned');
          
          v_assigned := v_assigned + 1;
          v_needed := v_needed - 1;
          
          EXIT WHEN v_needed <= 0;
        EXCEPTION WHEN OTHERS THEN
          v_conflicts := v_conflicts || jsonb_build_object(
            'shift_id', v_shift.id,
            'agent_id', v_agent.agent_id,
            'agent_name', v_agent.name,
            'error', SQLERRM
          );
        END;
      END LOOP;
      
      -- Track if shift is still understaffed
      IF v_needed > 0 THEN
        v_unassigned := v_unassigned + v_needed;
      END IF;
    END IF;
  END LOOP;
  
  RETURN QUERY SELECT v_assigned, v_unassigned, v_conflicts;
END;
$$;

-- Function: Get available agents for a specific shift
CREATE OR REPLACE FUNCTION public.get_available_agents_for_shift(
  p_shift_id UUID
)
RETURNS TABLE (
  agent_id UUID,
  agent_name TEXT,
  priority_score INTEGER,
  conflict_reason TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project_id UUID;
  v_date DATE;
  v_start_time TIME;
  v_end_time TIME;
BEGIN
  -- Get shift details
  SELECT project_id, date, start_time, end_time
  INTO v_project_id, v_date, v_start_time, v_end_time
  FROM shift_plans
  WHERE id = p_shift_id;
  
  RETURN QUERY
  SELECT 
    ws.agent_id,
    u.name,
    CASE 
      WHEN EXISTS (
        SELECT 1 FROM shift_assignments sa2
        JOIN shift_plans sp2 ON sa2.shift_id = sp2.id
        WHERE sa2.agent_id = ws.agent_id
          AND sp2.date = v_date
          AND sp2.start_time < v_end_time
          AND sp2.end_time > v_start_time
      ) THEN 0
      ELSE 10
    END as priority,
    CASE 
      WHEN EXISTS (
        SELECT 1 FROM shift_assignments sa2
        JOIN shift_plans sp2 ON sa2.shift_id = sp2.id
        WHERE sa2.agent_id = ws.agent_id
          AND sp2.date = v_date
          AND sp2.start_time < v_end_time
          AND sp2.end_time > v_start_time
      ) THEN 'Already assigned to overlapping shift'
      WHEN EXTRACT(DOW FROM v_date)::INTEGER = ws.day_off THEN 'Day off'
      ELSE NULL
    END as conflict
  FROM weekly_schedules ws
  JOIN project_agents pa ON ws.agent_id = pa.agent_id
  JOIN users u ON ws.agent_id = u.id
  WHERE pa.project_id = v_project_id
    AND v_date >= ws.week_start
    AND v_date < ws.week_start + INTERVAL '7 days'
    AND NOT EXISTS (
      SELECT 1 FROM shift_assignments
      WHERE shift_id = p_shift_id
        AND agent_id = ws.agent_id
    )
  ORDER BY priority DESC, u.name;
END;
$$;