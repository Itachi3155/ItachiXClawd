-- Korrektur: calculate_work_hours() soll auch Standardwerte setzen wenn kein Schedule gefunden wird
CREATE OR REPLACE FUNCTION public.calculate_work_hours()
RETURNS TRIGGER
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
    v_shift_hours NUMERIC;
    v_pause JSONB;
    v_schedule_found BOOLEAN := FALSE;
BEGIN
    -- Berechne Wochentag (ISO: 1=Montag, 7=Sonntag -> umwandeln zu 0=Sonntag, 1-6=Montag-Samstag)
    v_day_of_week := EXTRACT(ISODOW FROM NEW.date)::INTEGER;
    IF v_day_of_week = 7 THEN
        v_day_of_week := 0; -- Sonntag = 0
    END IF;
    
    -- PRIORITY 1: Check shift_plans (WMF planning)
    SELECT 
        EXTRACT(EPOCH FROM (sp.end_time - sp.start_time)) / 3600.0,
        true
    INTO v_planned_hours, v_schedule_found
    FROM shift_assignments sa
    JOIN shift_plans sp ON sa.shift_id = sp.id
    WHERE sa.agent_id = NEW.agent_id
    AND sp.project_id = NEW.project_id
    AND sp.date = NEW.date
    LIMIT 1;
    
    -- PRIORITY 2: Check weekly_schedules (Teamleader planning)
    IF NOT v_schedule_found THEN
        SELECT 
            CASE 
                WHEN ws.shift_type = 'frueh' THEN 8.5
                WHEN ws.shift_type = 'mittel' THEN 8.5
                WHEN ws.shift_type = 'spaet' THEN 8.5
                WHEN ws.shift_type = 'teilzeit' THEN 6.0
                WHEN ws.shift_end IS NOT NULL AND ws.shift_start IS NOT NULL THEN
                    EXTRACT(EPOCH FROM (ws.shift_end - ws.shift_start)) / 3600.0
                ELSE 8.0
            END,
            (v_day_of_week = ANY(ws.work_days)) AND (v_day_of_week != ws.day_off),
            true
        INTO v_shift_hours, v_is_work_day, v_schedule_found
        FROM weekly_schedules ws
        WHERE ws.agent_id = NEW.agent_id
        AND NEW.date >= ws.week_start
        AND NEW.date < ws.week_start + INTERVAL '7 days'
        ORDER BY ws.week_start DESC
        LIMIT 1;
        
        -- Setze planned_hours nur wenn es ein Arbeitstag ist
        IF v_schedule_found AND v_is_work_day = TRUE THEN
            v_planned_hours := v_shift_hours;
        END IF;
    END IF;
    
    -- FALLBACK: Wenn kein Schedule gefunden wurde, setze Standardwert 8.0 für Montag-Freitag
    IF NOT v_schedule_found AND v_day_of_week BETWEEN 1 AND 5 THEN
        v_planned_hours := 8.0;
        RAISE NOTICE 'No schedule found for agent % on date %, using default 8.0h for weekday', NEW.agent_id, NEW.date;
    END IF;
    
    -- Nur Zeiten berechnen wenn Session existiert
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
        v_net_hours := GREATEST(0, v_net_hours);
        
        -- Setze die berechneten Werte
        NEW.gross_hours := v_gross_hours;
        NEW.net_hours := v_net_hours;
    END IF;
    
    -- Setze planned_hours und delta_hours IMMER
    NEW.planned_hours := COALESCE(v_planned_hours, 0);
    NEW.delta_hours := COALESCE(v_net_hours, 0) - COALESCE(v_planned_hours, 0);
    
    RETURN NEW;
END;
$function$;