-- Funktion zur Berechnung der geplanten Stunden basierend auf shift_type
CREATE OR REPLACE FUNCTION calculate_planned_hours_from_shift_type(p_shift_type TEXT)
RETURNS NUMERIC AS $$
BEGIN
  RETURN CASE 
    WHEN p_shift_type IN ('frueh', 'Frühschicht', 'Fruehschicht') THEN 8.5
    WHEN p_shift_type IN ('mittel', 'Mittelschicht') THEN 8.5
    WHEN p_shift_type IN ('spaet', 'Spätschicht', 'Spaetschicht') THEN 8.5
    WHEN p_shift_type ILIKE 'teilzeit%' OR p_shift_type = 'Teilzeit' THEN 6.0
    WHEN p_shift_type IN ('Frei', 'Urlaub', 'Krank') THEN 0
    ELSE 8.0
  END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Trigger-Funktion zur automatischen Synchronisation von planned_hours
CREATE OR REPLACE FUNCTION sync_planned_hours_to_work_session()
RETURNS TRIGGER AS $$
DECLARE
  v_shift_type TEXT;
  v_shift_start TIME;
  v_shift_end TIME;
  v_calculated_hours NUMERIC;
  v_day_of_week INTEGER;
BEGIN
  -- Nur synchronisieren, wenn planned_hours NULL oder 0 ist
  IF NEW.planned_hours IS NULL OR NEW.planned_hours = 0 THEN
    
    -- Berechne Wochentag (1=Montag, 7=Sonntag)
    v_day_of_week := CASE 
      WHEN EXTRACT(DOW FROM NEW.date) = 0 THEN 7 
      ELSE EXTRACT(DOW FROM NEW.date)::INTEGER 
    END;
    
    -- Prüfe zuerst shift_overrides für dieses spezifische Datum
    SELECT 
      so.shift_type,
      so.shift_start,
      so.shift_end
    INTO 
      v_shift_type,
      v_shift_start,
      v_shift_end
    FROM shift_overrides so
    WHERE so.agent_id = NEW.agent_id
      AND so.date = NEW.date
    LIMIT 1;
    
    -- Falls kein Override existiert, prüfe weekly_schedules
    IF v_shift_type IS NULL THEN
      SELECT 
        ws.shift_type,
        ws.shift_start,
        ws.shift_end
      INTO 
        v_shift_type,
        v_shift_start,
        v_shift_end
      FROM weekly_schedules ws
      WHERE ws.agent_id = NEW.agent_id
        AND NEW.date >= ws.week_start
        AND NEW.date < ws.week_start + INTERVAL '7 days'
        AND (
          -- Entweder ist dieser Tag in work_days enthalten
          (ws.work_days IS NOT NULL AND v_day_of_week = ANY(ws.work_days))
          -- Oder es gibt kein work_days Array und es ist nicht der day_off
          OR (ws.work_days IS NULL AND v_day_of_week != ws.day_off)
        )
      ORDER BY ws.week_start DESC
      LIMIT 1;
    END IF;
    
    -- Falls immer noch kein Shift gefunden, prüfe work_plans
    IF v_shift_type IS NULL THEN
      SELECT 
        wp.planned_hours
      INTO 
        v_calculated_hours
      FROM work_plans wp
      WHERE wp.agent_id = NEW.agent_id
        AND wp.date = NEW.date
        AND wp.project_id = NEW.project_id
      LIMIT 1;
      
      IF v_calculated_hours IS NOT NULL THEN
        NEW.planned_hours := v_calculated_hours;
      END IF;
    END IF;
    
    -- Berechne planned_hours aus shift_type
    IF v_shift_type IS NOT NULL AND (NEW.planned_hours IS NULL OR NEW.planned_hours = 0) THEN
      NEW.planned_hours := calculate_planned_hours_from_shift_type(v_shift_type);
    END IF;
    
    -- Falls planned_hours immer noch NULL, setze auf 0
    IF NEW.planned_hours IS NULL THEN
      NEW.planned_hours := 0;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Erstelle den Trigger
DROP TRIGGER IF EXISTS trigger_sync_planned_hours_before_insert_update ON work_sessions;

CREATE TRIGGER trigger_sync_planned_hours_before_insert_update
  BEFORE INSERT OR UPDATE ON work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION sync_planned_hours_to_work_session();

-- Aktualisiere alle bestehenden work_sessions mit korrekten planned_hours
-- Nur Sessions der letzten 90 Tage, um Performance zu gewährleisten
UPDATE work_sessions ws
SET planned_hours = COALESCE(
  (
    SELECT calculate_planned_hours_from_shift_type(so.shift_type)
    FROM shift_overrides so
    WHERE so.agent_id = ws.agent_id
      AND so.date = ws.date
    LIMIT 1
  ),
  (
    SELECT calculate_planned_hours_from_shift_type(wsch.shift_type)
    FROM weekly_schedules wsch
    WHERE wsch.agent_id = ws.agent_id
      AND ws.date >= wsch.week_start
      AND ws.date < wsch.week_start + INTERVAL '7 days'
      AND (
        (wsch.work_days IS NOT NULL AND EXTRACT(DOW FROM ws.date)::INTEGER = ANY(wsch.work_days))
        OR (wsch.work_days IS NULL AND EXTRACT(DOW FROM ws.date)::INTEGER != wsch.day_off)
      )
    ORDER BY wsch.week_start DESC
    LIMIT 1
  ),
  (
    SELECT wp.planned_hours
    FROM work_plans wp
    WHERE wp.agent_id = ws.agent_id
      AND wp.date = ws.date
      AND wp.project_id = ws.project_id
    LIMIT 1
  ),
  0
)
WHERE (ws.planned_hours IS NULL OR ws.planned_hours = 0)
  AND ws.date >= CURRENT_DATE - INTERVAL '90 days';

-- Kommentare hinzufügen
COMMENT ON FUNCTION calculate_planned_hours_from_shift_type(TEXT) IS 
'Berechnet die geplanten Arbeitsstunden basierend auf dem Schichttyp';

COMMENT ON FUNCTION sync_planned_hours_to_work_session() IS 
'Trigger-Funktion die automatisch planned_hours aus weekly_schedules, shift_overrides oder work_plans synchronisiert';

COMMENT ON TRIGGER trigger_sync_planned_hours_before_insert_update ON work_sessions IS 
'Synchronisiert automatisch planned_hours beim Einfügen/Aktualisieren von work_sessions';