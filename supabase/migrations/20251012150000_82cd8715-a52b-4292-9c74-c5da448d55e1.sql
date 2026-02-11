-- Fix auto_create_daily_shifts with RLS bypass
CREATE OR REPLACE FUNCTION public.auto_create_daily_shifts(p_project_id uuid, p_date date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  shift_count INTEGER := 0;
  peak_record RECORD;
  current_user_id UUID;
BEGIN
  -- Bypass RLS for this function
  SET LOCAL row_security = off;
  
  -- Get current user ID
  current_user_id := public.get_current_user_id();
  
  -- Delete existing auto-generated shifts for this day
  DELETE FROM shift_plans 
  WHERE project_id = p_project_id 
    AND date = p_date 
    AND is_auto_generated = true;

  -- Create new shifts based on peak times
  FOR peak_record IN 
    SELECT * FROM generate_shifts_from_peak_times(p_project_id, p_date)
  LOOP
    INSERT INTO shift_plans (
      project_id,
      date,
      start_time,
      end_time,
      required_agents,
      peak_time_id,
      is_auto_generated,
      created_by
    ) VALUES (
      p_project_id,
      p_date,
      peak_record.time_start,
      peak_record.time_end,
      peak_record.required_agents,
      peak_record.peak_time_id,
      true,
      current_user_id
    );
    shift_count := shift_count + 1;
  END LOOP;

  RETURN shift_count;
END;
$function$;

-- Fix auto_assign_agents_to_shifts with RLS bypass and work_days check
CREATE OR REPLACE FUNCTION public.auto_assign_agents_to_shifts(p_project_id uuid, p_date date)
RETURNS TABLE(assigned_count integer, unassigned_count integer, conflicts jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_assigned INTEGER := 0;
  v_unassigned INTEGER := 0;
  v_conflicts JSONB := '[]'::jsonb;
  v_shift RECORD;
  v_agent RECORD;
  v_needed INTEGER;
  v_day_of_week INTEGER;
BEGIN
  -- Bypass RLS for this function
  SET LOCAL row_security = off;
  
  -- Get ISO day of week (1=Monday, 7=Sunday)
  v_day_of_week := EXTRACT(ISODOW FROM p_date)::INTEGER;
  
  -- Map Sunday from 7 to 0 for consistency with work_days array
  IF v_day_of_week = 7 THEN
    v_day_of_week := 0;
  END IF;
  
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
          -- Check if day is in work_days
          AND v_day_of_week = ANY(ws.work_days)
          -- And it's not the day off
          AND v_day_of_week != ws.day_off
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
$function$;