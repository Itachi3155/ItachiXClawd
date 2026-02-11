-- Fix planned hours calculation for shift types in get_team_work_status function
CREATE OR REPLACE FUNCTION public.get_team_work_status(p_date date)
 RETURNS TABLE(agent_id uuid, agent_name text, shift_type text, shift_start time without time zone, shift_end time without time zone, planned_hours numeric, is_day_off boolean, actual_start_time timestamp with time zone, actual_end_time timestamp with time zone, actual_hours numeric, status text, is_sick boolean, sick_reason text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  WITH agent_list AS (
    SELECT DISTINCT
      u.id as agent_id,
      u.name as agent_name
    FROM users u
    JOIN project_agents pa ON u.id = pa.agent_id
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users tl ON pt.teamleader_id = tl.id
    WHERE tl.auth_user_id = auth.uid()
    AND u.role = 'AGENT'
  ),
  schedule_info AS (
    SELECT 
      al.agent_id,
      al.agent_name,
      ws.shift_type,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN '08:00'::TIME
        WHEN ws.shift_type = 'mittel' THEN '09:30'::TIME
        WHEN ws.shift_type = 'spaet' THEN '11:30'::TIME
        ELSE ws.shift_start
      END as shift_start,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN '16:30'::TIME
        WHEN ws.shift_type = 'mittel' THEN '18:00'::TIME
        WHEN ws.shift_type = 'spaet' THEN '20:00'::TIME
        ELSE ws.shift_end
      END as shift_end,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN 8.5  -- 8:00-16:30 = 8.5h
        WHEN ws.shift_type = 'mittel' THEN 8.5  -- 9:30-18:00 = 8.5h
        WHEN ws.shift_type = 'spaet' THEN 8.5   -- 11:30-20:00 = 8.5h
        WHEN ws.shift_type = 'teilzeit' THEN 6.0
        ELSE 8.0
      END as planned_hours,
      EXTRACT(DOW FROM p_date) = ws.day_off as is_day_off
    FROM agent_list al
    LEFT JOIN weekly_schedules ws ON al.agent_id = ws.agent_id
      AND p_date >= ws.week_start
      AND p_date < ws.week_start + INTERVAL '7 days'
  ),
  work_sessions_info AS (
    SELECT 
      si.agent_id,
      si.agent_name,
      si.shift_type,
      si.shift_start,
      si.shift_end,
      si.planned_hours,
      si.is_day_off,
      wss.start_time as actual_start_time,
      wss.end_time as actual_end_time,
      COALESCE(wss.net_hours, 0) as actual_hours,
      COALESCE(wss.status, 'not_started') as status
    FROM schedule_info si
    LEFT JOIN work_sessions wss ON si.agent_id = wss.agent_id AND wss.date = p_date
  )
  SELECT 
    wsi.agent_id,
    wsi.agent_name,
    COALESCE(wsi.shift_type, 'nicht_geplant') as shift_type,
    wsi.shift_start,
    wsi.shift_end,
    COALESCE(wsi.planned_hours, 0) as planned_hours,
    COALESCE(wsi.is_day_off, false) as is_day_off,
    wsi.actual_start_time,
    wsi.actual_end_time,
    wsi.actual_hours,
    wsi.status,
    CASE WHEN sd.id IS NOT NULL THEN true ELSE false END as is_sick,
    sd.reason as sick_reason
  FROM work_sessions_info wsi
  LEFT JOIN sick_days sd ON wsi.agent_id = sd.agent_id AND sd.date = p_date
  ORDER BY wsi.agent_name;
END;
$function$;

-- Fix planned hours calculation in calculate_work_hours trigger function
CREATE OR REPLACE FUNCTION public.calculate_work_hours()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_gross_hours NUMERIC := 0;
    v_net_hours NUMERIC := 0;
    v_small_pause_duration NUMERIC := 0;
    v_large_pause_duration NUMERIC := 0;
    v_planned_hours NUMERIC := 0;
    v_shift_hours NUMERIC := 8; -- Default 8 hours
BEGIN
    -- Only calculate if session is complete (has end_time)
    IF NEW.end_time IS NOT NULL AND NEW.start_time IS NOT NULL THEN
        -- Calculate gross hours (total time between start and end)
        v_gross_hours := EXTRACT(EPOCH FROM (NEW.end_time - NEW.start_time)) / 3600.0;
        
        -- Calculate pause durations
        IF NEW.pause_small_start IS NOT NULL AND NEW.pause_small_end IS NOT NULL THEN
            v_small_pause_duration := EXTRACT(EPOCH FROM (NEW.pause_small_end - NEW.pause_small_start)) / 3600.0;
        END IF;
        
        IF NEW.pause_large_start IS NOT NULL AND NEW.pause_large_end IS NOT NULL THEN
            v_large_pause_duration := EXTRACT(EPOCH FROM (NEW.pause_large_end - NEW.pause_large_start)) / 3600.0;
        END IF;
        
        -- Calculate net hours (gross minus pauses)
        v_net_hours := v_gross_hours - v_small_pause_duration - v_large_pause_duration;
        
        -- Get planned hours from weekly_schedules with correct calculation
        SELECT 
            CASE 
                WHEN shift_type = 'frueh' THEN 8.5   -- 8:00-16:30 = 8.5h
                WHEN shift_type = 'mittel' THEN 8.5  -- 9:30-18:00 = 8.5h
                WHEN shift_type = 'spaet' THEN 8.5   -- 11:30-20:00 = 8.5h
                WHEN shift_type = 'teilzeit' THEN 6.0
                ELSE 8.0
            END INTO v_planned_hours
        FROM weekly_schedules ws
        WHERE ws.agent_id = NEW.agent_id
        AND NEW.date >= ws.week_start
        AND NEW.date < ws.week_start + INTERVAL '7 days'
        AND EXTRACT(DOW FROM NEW.date) != ws.day_off
        ORDER BY ws.week_start DESC
        LIMIT 1;
        
        -- If no weekly schedule found, try to get from work_plans (fallback)
        IF v_planned_hours IS NULL OR v_planned_hours = 0 THEN
            SELECT planned_hours INTO v_planned_hours
            FROM work_plans wp
            WHERE wp.agent_id = NEW.agent_id
            AND wp.project_id = NEW.project_id
            AND wp.date = NEW.date;
        END IF;
        
        -- Default to 8 hours if no plan found
        IF v_planned_hours IS NULL THEN
            v_planned_hours := v_shift_hours;
        END IF;
        
        -- Update the record
        NEW.gross_hours := v_gross_hours;
        NEW.net_hours := v_net_hours;
        NEW.planned_hours := v_planned_hours;
        NEW.delta_hours := v_net_hours - v_planned_hours;
    ELSE
        -- Session not complete, set planned hours only
        SELECT 
            CASE 
                WHEN shift_type = 'frueh' THEN 8.5   -- 8:00-16:30 = 8.5h
                WHEN shift_type = 'mittel' THEN 8.5  -- 9:30-18:00 = 8.5h
                WHEN shift_type = 'spaet' THEN 8.5   -- 11:30-20:00 = 8.5h
                WHEN shift_type = 'teilzeit' THEN 6.0
                ELSE 8.0
            END INTO v_planned_hours
        FROM weekly_schedules ws
        WHERE ws.agent_id = NEW.agent_id
        AND NEW.date >= ws.week_start
        AND NEW.date < ws.week_start + INTERVAL '7 days'
        AND EXTRACT(DOW FROM NEW.date) != ws.day_off
        ORDER BY ws.week_start DESC
        LIMIT 1;
        
        IF v_planned_hours IS NULL THEN
            v_planned_hours := v_shift_hours;
        END IF;
        
        NEW.planned_hours := v_planned_hours;
        NEW.delta_hours := 0;
    END IF;
    
    RETURN NEW;
END;
$function$;