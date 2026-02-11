-- Ändere calculate_work_hours() um Soll-Stunden aus Arbeitsvertrag zu berechnen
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
    v_monthly_contract_hours NUMERIC;
    v_working_days_in_month INTEGER;
    v_day_of_week INTEGER;
    v_is_work_day BOOLEAN := FALSE;
    v_pause JSONB;
BEGIN
    -- Berechne Wochentag (ISO: 1=Montag, 7=Sonntag -> umwandeln zu 0=Sonntag, 1-6=Montag-Samstag)
    v_day_of_week := EXTRACT(ISODOW FROM NEW.date)::INTEGER;
    IF v_day_of_week = 7 THEN
        v_day_of_week := 0; -- Sonntag = 0
    END IF;
    
    -- Hole monatliche Vertragsstunden vom Agenten
    SELECT u.monthly_contract_hours
    INTO v_monthly_contract_hours
    FROM users u
    WHERE u.id = NEW.agent_id;
    
    -- Wenn monatliche Stunden definiert sind, berechne tägliche Soll-Stunden
    IF v_monthly_contract_hours IS NOT NULL AND v_monthly_contract_hours > 0 THEN
        -- Berechne Anzahl der Arbeitstage im Monat basierend auf weekly_schedule
        SELECT COUNT(DISTINCT d.day)
        INTO v_working_days_in_month
        FROM generate_series(
            date_trunc('month', NEW.date)::date,
            (date_trunc('month', NEW.date) + INTERVAL '1 month - 1 day')::date,
            '1 day'::interval
        ) AS d(day)
        JOIN weekly_schedules ws ON ws.agent_id = NEW.agent_id
        WHERE d.day >= ws.week_start
        AND d.day < ws.week_start + INTERVAL '7 days'
        AND (
            CASE 
                WHEN EXTRACT(ISODOW FROM d.day)::INTEGER = 7 THEN 0 
                ELSE EXTRACT(ISODOW FROM d.day)::INTEGER 
            END
        ) = ANY(ws.work_days)
        AND (
            CASE 
                WHEN EXTRACT(ISODOW FROM d.day)::INTEGER = 7 THEN 0 
                ELSE EXTRACT(ISODOW FROM d.day)::INTEGER 
            END
        ) != ws.day_off;
        
        -- Prüfe ob heute ein Arbeitstag ist
        SELECT EXISTS (
            SELECT 1 FROM weekly_schedules ws
            WHERE ws.agent_id = NEW.agent_id
            AND NEW.date >= ws.week_start
            AND NEW.date < ws.week_start + INTERVAL '7 days'
            AND v_day_of_week = ANY(ws.work_days)
            AND v_day_of_week != ws.day_off
        ) INTO v_is_work_day;
        
        -- Berechne Soll-Stunden: Monatsstunden / Arbeitstage (nur wenn heute Arbeitstag)
        IF v_is_work_day AND v_working_days_in_month > 0 THEN
            v_planned_hours := v_monthly_contract_hours / v_working_days_in_month;
        ELSE
            v_planned_hours := 0;
        END IF;
    ELSE
        -- FALLBACK: Wenn keine Vertragsstunden, nutze 8.0 für Montag-Freitag
        IF v_day_of_week BETWEEN 1 AND 5 THEN
            v_planned_hours := 8.0;
        ELSE
            v_planned_hours := 0;
        END IF;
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
    NEW.planned_hours := ROUND(v_planned_hours, 2);
    NEW.delta_hours := COALESCE(v_net_hours, 0) - v_planned_hours;
    
    RETURN NEW;
END;
$function$;