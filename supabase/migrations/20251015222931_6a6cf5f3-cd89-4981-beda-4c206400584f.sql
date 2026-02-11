-- Verbesserte Funktion zur Berechnung der Arbeitsstunden
-- Basiert auf small_pauses und large_pauses JSON Arrays
CREATE OR REPLACE FUNCTION public.calculate_work_hours()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_gross_hours NUMERIC := 0;
    v_net_hours NUMERIC := 0;
    v_small_pause_total_seconds NUMERIC := 0;
    v_large_pause_total_seconds NUMERIC := 0;
    v_planned_hours NUMERIC := 0;
    v_day_of_week INTEGER;
    v_is_work_day BOOLEAN := FALSE;
    v_shift_start TIME;
    v_shift_end TIME;
    v_pause JSONB;
BEGIN
    -- Nur berechnen wenn Session existiert
    IF NEW.start_time IS NOT NULL THEN
        -- Berechne Brutto-Stunden (Gesamtzeit von Start bis Ende oder jetzt)
        IF NEW.end_time IS NOT NULL THEN
            v_gross_hours := EXTRACT(EPOCH FROM (NEW.end_time - NEW.start_time)) / 3600.0;
        ELSE
            v_gross_hours := EXTRACT(EPOCH FROM (NOW() - NEW.start_time)) / 3600.0;
        END IF;
        
        -- Berechne kleine Pausen aus dem JSON Array
        IF NEW.small_pauses IS NOT NULL AND jsonb_array_length(NEW.small_pauses) > 0 THEN
            FOR v_pause IN SELECT * FROM jsonb_array_elements(NEW.small_pauses)
            LOOP
                IF v_pause->>'start' IS NOT NULL AND v_pause->>'end' IS NOT NULL THEN
                    v_small_pause_total_seconds := v_small_pause_total_seconds + 
                        EXTRACT(EPOCH FROM (
                            (v_pause->>'end')::TIMESTAMP WITH TIME ZONE - 
                            (v_pause->>'start')::TIMESTAMP WITH TIME ZONE
                        ));
                END IF;
            END LOOP;
        END IF;
        
        -- Berechne große Pausen aus dem JSON Array
        IF NEW.large_pauses IS NOT NULL AND jsonb_array_length(NEW.large_pauses) > 0 THEN
            FOR v_pause IN SELECT * FROM jsonb_array_elements(NEW.large_pauses)
            LOOP
                IF v_pause->>'start' IS NOT NULL AND v_pause->>'end' IS NOT NULL THEN
                    v_large_pause_total_seconds := v_large_pause_total_seconds + 
                        EXTRACT(EPOCH FROM (
                            (v_pause->>'end')::TIMESTAMP WITH TIME ZONE - 
                            (v_pause->>'start')::TIMESTAMP WITH TIME ZONE
                        ));
                END IF;
            END LOOP;
        END IF;
        
        -- Wenn aktuell in Pause, addiere die laufende Pause
        IF NEW.current_pause_start IS NOT NULL AND NEW.status IN ('pause_small', 'pause_large') THEN
            IF NEW.status = 'pause_small' THEN
                v_small_pause_total_seconds := v_small_pause_total_seconds + 
                    EXTRACT(EPOCH FROM (NOW() - NEW.current_pause_start));
            ELSIF NEW.status = 'pause_large' THEN
                v_large_pause_total_seconds := v_large_pause_total_seconds + 
                    EXTRACT(EPOCH FROM (NOW() - NEW.current_pause_start));
            END IF;
        END IF;
        
        -- Speichere Pausenzeiten in Minuten
        NEW.pause_small_total_minutes := v_small_pause_total_seconds / 60.0;
        NEW.pause_large_total_minutes := v_large_pause_total_seconds / 60.0;
        
        -- Berechne Netto-Stunden (Brutto minus Pausen)
        v_net_hours := v_gross_hours - (v_small_pause_total_seconds / 3600.0) - (v_large_pause_total_seconds / 3600.0);
        v_net_hours := GREATEST(0, v_net_hours); -- Keine negativen Werte
        
        -- PRIORITY 1: Check shift_plans (WMF planning)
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
        
        -- PRIORITY 2: Check weekly_schedules (Teamleader planning)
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
        
        -- Setze die berechneten Werte
        NEW.gross_hours := v_gross_hours;
        NEW.net_hours := v_net_hours;
        NEW.planned_hours := COALESCE(v_planned_hours, 0);
        NEW.delta_hours := v_net_hours - COALESCE(v_planned_hours, 0);
    END IF;
    
    RETURN NEW;
END;
$function$;

-- Status-Normalisierung: Konvertiere alte "paused_*" zu "pause_*"
UPDATE work_sessions 
SET status = 'pause_small' 
WHERE status = 'paused_small';

UPDATE work_sessions 
SET status = 'pause_large' 
WHERE status = 'paused_large';

UPDATE work_sessions 
SET status = 'working' 
WHERE status = 'logged_in';

-- Kommentar: Erkläre die Status-Werte
COMMENT ON COLUMN work_sessions.status IS 'Status values: working, pause_small, pause_large, logged_out';