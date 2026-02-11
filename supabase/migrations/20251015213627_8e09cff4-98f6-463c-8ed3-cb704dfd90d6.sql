-- Korrigiere die calculate_work_hours Funktion
-- Sie soll nur dann planned_hours setzen, wenn der Agent tatsächlich geplant ist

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
    v_shift_hours NUMERIC := 0;
    v_day_of_week INTEGER;
    v_is_work_day BOOLEAN := FALSE;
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
        
        -- Get day of week (0=Sunday, 1=Monday, ..., 6=Saturday)
        v_day_of_week := EXTRACT(ISODOW FROM NEW.date)::INTEGER;
        IF v_day_of_week = 7 THEN
            v_day_of_week := 0; -- Convert Sunday from 7 to 0
        END IF;
        
        -- Check if agent has a weekly schedule for this date
        SELECT 
            CASE 
                WHEN shift_type = 'frueh' THEN 8.5   -- 8:00-16:30 = 8.5h
                WHEN shift_type = 'mittel' THEN 8.5  -- 9:30-18:00 = 8.5h
                WHEN shift_type = 'spaet' THEN 8.5   -- 11:30-20:00 = 8.5h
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
        
        -- If no weekly schedule found OR not a work day, set planned hours to 0
        IF v_planned_hours IS NULL OR v_is_work_day = FALSE THEN
            v_planned_hours := 0;
        END IF;
        
        -- Update the record
        NEW.gross_hours := v_gross_hours;
        NEW.net_hours := v_net_hours;
        NEW.planned_hours := v_planned_hours;
        NEW.delta_hours := v_net_hours - v_planned_hours;
    ELSE
        -- Session not complete, try to get planned hours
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
        
        NEW.planned_hours := v_planned_hours;
        NEW.delta_hours := 0;
    END IF;
    
    RETURN NEW;
END;
$function$;

-- Aktualisiere alle existierenden work_sessions mit korrekten planned_hours
UPDATE work_sessions ws
SET 
    planned_hours = CASE
        WHEN EXISTS (
            SELECT 1 FROM weekly_schedules wsch
            WHERE wsch.agent_id = ws.agent_id
            AND ws.date >= wsch.week_start
            AND ws.date < wsch.week_start + INTERVAL '7 days'
            AND (
                CASE WHEN EXTRACT(ISODOW FROM ws.date) = 7 THEN 0 
                ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER END
            ) = ANY(wsch.work_days)
            AND (
                CASE WHEN EXTRACT(ISODOW FROM ws.date) = 7 THEN 0 
                ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER END
            ) != wsch.day_off
        ) THEN ws.planned_hours
        ELSE 0
    END,
    delta_hours = COALESCE(ws.net_hours, 0) - CASE
        WHEN EXISTS (
            SELECT 1 FROM weekly_schedules wsch
            WHERE wsch.agent_id = ws.agent_id
            AND ws.date >= wsch.week_start
            AND ws.date < wsch.week_start + INTERVAL '7 days'
            AND (
                CASE WHEN EXTRACT(ISODOW FROM ws.date) = 7 THEN 0 
                ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER END
            ) = ANY(wsch.work_days)
            AND (
                CASE WHEN EXTRACT(ISODOW FROM ws.date) = 7 THEN 0 
                ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER END
            ) != wsch.day_off
        ) THEN ws.planned_hours
        ELSE 0
    END
WHERE planned_hours > 0 
AND NOT EXISTS (
    SELECT 1 FROM weekly_schedules wsch
    WHERE wsch.agent_id = ws.agent_id
    AND ws.date >= wsch.week_start
    AND ws.date < wsch.week_start + INTERVAL '7 days'
    AND (
        CASE WHEN EXTRACT(ISODOW FROM ws.date) = 7 THEN 0 
        ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER END
    ) = ANY(wsch.work_days)
    AND (
        CASE WHEN EXTRACT(ISODOW FROM ws.date) = 7 THEN 0 
        ELSE EXTRACT(ISODOW FROM ws.date)::INTEGER END
    ) != wsch.day_off
);