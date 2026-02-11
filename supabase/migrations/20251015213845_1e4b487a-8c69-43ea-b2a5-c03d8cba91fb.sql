-- Erweitere calculate_work_hours um Unterstützung für shift_plans (WMF-Planung)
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
    v_day_of_week INTEGER;
    v_is_work_day BOOLEAN := FALSE;
    v_shift_start TIME;
    v_shift_end TIME;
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
        
        -- PRIORITY 1: Check if agent is assigned to a shift_plan (WMF planning)
        SELECT 
            EXTRACT(EPOCH FROM (sp.end_time - sp.start_time)) / 3600.0,
            sp.start_time,
            sp.end_time
        INTO v_planned_hours, v_shift_start, v_shift_end
        FROM shift_assignments sa
        JOIN shift_plans sp ON sa.shift_id = sp.id
        WHERE sa.agent_id = NEW.agent_id
        AND sp.project_id = NEW.project_id
        AND sp.date = NEW.date
        LIMIT 1;
        
        -- PRIORITY 2: If no shift_plan found, check weekly_schedules (Teamleader planning)
        IF v_planned_hours IS NULL THEN
            v_day_of_week := EXTRACT(ISODOW FROM NEW.date)::INTEGER;
            IF v_day_of_week = 7 THEN
                v_day_of_week := 0;
            END IF;
            
            SELECT 
                CASE 
                    WHEN shift_type = 'frueh' THEN 8.5
                    WHEN shift_type = 'mittel' THEN 8.5
                    WHEN shift_type = 'spaet' THEN 8.5
                    WHEN shift_type = 'teilzeit' THEN 6.0
                    ELSE 8.0
                END,
                v_day_of_week = ANY(work_days) AND v_day_of_week != day_off
            INTO v_planned_hours, v_is_work_day
            FROM weekly_schedules ws
            WHERE ws.agent_id = NEW.agent_id
            AND NEW.date >= ws.week_start
            AND NEW.date < ws.week_start + INTERVAL '7 days'
            ORDER BY ws.week_start DESC
            LIMIT 1;
            
            -- If no weekly schedule found OR not a work day
            IF v_planned_hours IS NULL OR v_is_work_day = FALSE THEN
                v_planned_hours := 0;
            END IF;
        END IF;
        
        -- Update the record
        NEW.gross_hours := v_gross_hours;
        NEW.net_hours := v_net_hours;
        NEW.planned_hours := COALESCE(v_planned_hours, 0);
        NEW.delta_hours := v_net_hours - COALESCE(v_planned_hours, 0);
    ELSE
        -- Session not complete, try to get planned hours
        
        -- PRIORITY 1: Check shift_plans
        SELECT 
            EXTRACT(EPOCH FROM (sp.end_time - sp.start_time)) / 3600.0
        INTO v_planned_hours
        FROM shift_assignments sa
        JOIN shift_plans sp ON sa.shift_id = sp.id
        WHERE sa.agent_id = NEW.agent_id
        AND sp.project_id = NEW.project_id
        AND sp.date = NEW.date
        LIMIT 1;
        
        -- PRIORITY 2: Check weekly_schedules
        IF v_planned_hours IS NULL THEN
            v_day_of_week := EXTRACT(ISODOW FROM NEW.date)::INTEGER;
            IF v_day_of_week = 7 THEN
                v_day_of_week := 0;
            END IF;
            
            SELECT 
                CASE 
                    WHEN shift_type = 'frueh' THEN 8.5
                    WHEN shift_type = 'mittel' THEN 8.5
                    WHEN shift_type = 'spaet' THEN 8.5
                    WHEN shift_type = 'teilzeit' THEN 6.0
                    ELSE 8.0
                END,
                v_day_of_week = ANY(work_days) AND v_day_of_week != day_off
            INTO v_planned_hours, v_is_work_day
            FROM weekly_schedules ws
            WHERE ws.agent_id = NEW.agent_id
            AND NEW.date >= ws.week_start
            AND NEW.date < ws.week_start + INTERVAL '7 days'
            ORDER BY ws.week_start DESC
            LIMIT 1;
            
            IF v_planned_hours IS NULL OR v_is_work_day = FALSE THEN
                v_planned_hours := 0;
            END IF;
        END IF;
        
        NEW.planned_hours := COALESCE(v_planned_hours, 0);
        NEW.delta_hours := 0;
    END IF;
    
    RETURN NEW;
END;
$function$;