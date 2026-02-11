-- Drop and recreate the get_team_work_summary function with corrected logic
DROP FUNCTION IF EXISTS public.get_team_work_summary(date, date);

-- Update the calculate_work_hours function to get planned hours from weekly_schedules
CREATE OR REPLACE FUNCTION calculate_work_hours()
RETURNS TRIGGER AS $$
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
        
        -- Get planned hours from weekly_schedules
        SELECT 
            CASE 
                WHEN shift_type = 'frueh' THEN 8.0
                WHEN shift_type = 'spaet' THEN 8.0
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
                WHEN shift_type = 'frueh' THEN 8.0
                WHEN shift_type = 'spaet' THEN 8.0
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
$$ LANGUAGE plpgsql;

-- Create the get_team_work_summary function with correct return type
CREATE OR REPLACE FUNCTION get_team_work_summary(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS TABLE (
    agent_id UUID,
    agent_name TEXT,
    total_planned_hours NUMERIC,
    total_actual_hours NUMERIC,
    total_delta_hours NUMERIC,
    sessions_count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    WITH agent_summary AS (
        SELECT 
            ws.agent_id,
            u.name as agent_name,
            SUM(COALESCE(ws.planned_hours, 0)) as total_planned_hours,
            SUM(COALESCE(ws.net_hours, 0)) as total_actual_hours,
            SUM(COALESCE(ws.delta_hours, 0)) as total_delta_hours,
            COUNT(ws.id) as sessions_count
        FROM work_sessions ws
        JOIN users u ON ws.agent_id = u.id
        WHERE ws.date >= p_start_date 
        AND ws.date <= p_end_date
        AND EXISTS (
            SELECT 1 FROM project_agents pa 
            JOIN project_teamleaders pt ON pa.project_id = pt.project_id
            JOIN users tl ON pt.teamleader_id = tl.id
            WHERE pa.agent_id = ws.agent_id 
            AND tl.auth_user_id = auth.uid()
        )
        GROUP BY ws.agent_id, u.name
    )
    SELECT 
        a.agent_id,
        a.agent_name,
        a.total_planned_hours,
        a.total_actual_hours,
        a.total_delta_hours,
        a.sessions_count
    FROM agent_summary a
    ORDER BY a.agent_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update existing work_sessions to recalculate planned_hours from weekly_schedules
UPDATE work_sessions 
SET planned_hours = (
    SELECT 
        CASE 
            WHEN ws_sched.shift_type = 'frueh' THEN 8.0
            WHEN ws_sched.shift_type = 'spaet' THEN 8.0
            WHEN ws_sched.shift_type = 'teilzeit' THEN 6.0
            ELSE 8.0
        END
    FROM weekly_schedules ws_sched
    WHERE ws_sched.agent_id = work_sessions.agent_id
    AND work_sessions.date >= ws_sched.week_start
    AND work_sessions.date < ws_sched.week_start + INTERVAL '7 days'
    AND EXTRACT(DOW FROM work_sessions.date) != ws_sched.day_off
    ORDER BY ws_sched.week_start DESC
    LIMIT 1
),
delta_hours = COALESCE(net_hours, 0) - COALESCE((
    SELECT 
        CASE 
            WHEN ws_sched.shift_type = 'frueh' THEN 8.0
            WHEN ws_sched.shift_type = 'spaet' THEN 8.0
            WHEN ws_sched.shift_type = 'teilzeit' THEN 6.0
            ELSE 8.0
        END
    FROM weekly_schedules ws_sched
    WHERE ws_sched.agent_id = work_sessions.agent_id
    AND work_sessions.date >= ws_sched.week_start
    AND work_sessions.date < ws_sched.week_start + INTERVAL '7 days'
    AND EXTRACT(DOW FROM work_sessions.date) != ws_sched.day_off
    ORDER BY ws_sched.week_start DESC
    LIMIT 1
), 8.0);