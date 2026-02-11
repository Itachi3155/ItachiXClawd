-- 1. Funktion: Verhindert Ausstempeln wenn noch Pause läuft
CREATE OR REPLACE FUNCTION prevent_logout_during_active_pause()
RETURNS TRIGGER AS $$
DECLARE
  has_active_small_pause BOOLEAN;
  has_active_large_pause BOOLEAN;
BEGIN
  -- Nur prüfen wenn Status auf 'logged_out' oder 'finished' gesetzt wird
  IF NEW.status IN ('logged_out', 'finished') AND OLD.status NOT IN ('logged_out', 'finished') THEN
    
    -- Prüfe ob kleine Pause läuft (end: null)
    SELECT EXISTS (
      SELECT 1 
      FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
      WHERE pause->>'end' IS NULL
    ) INTO has_active_small_pause;
    
    -- Prüfe ob große Pause läuft (end: null)
    SELECT EXISTS (
      SELECT 1 
      FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
      WHERE pause->>'end' IS NULL
    ) INTO has_active_large_pause;
    
    -- FEHLER werfen wenn Pause läuft
    IF has_active_small_pause OR has_active_large_pause THEN
      RAISE EXCEPTION 'Ausstempeln nicht möglich: Sie müssen zuerst die laufende Pause beenden.'
        USING HINT = 'Beenden Sie die aktive Pause bevor Sie sich ausstempeln.';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Trigger vor UPDATE ausführen
DROP TRIGGER IF EXISTS trigger_prevent_logout_during_pause ON work_sessions;
CREATE TRIGGER trigger_prevent_logout_during_pause
BEFORE UPDATE ON work_sessions
FOR EACH ROW
EXECUTE FUNCTION prevent_logout_during_active_pause();

-- 3. Update sync_pause_fields_from_jsonb mit korrekter Pausenberechnung (inkl. laufende Pausen)
CREATE OR REPLACE FUNCTION sync_pause_fields_from_jsonb()
RETURNS TRIGGER AS $$
BEGIN
  -- Sync small_pauses → pause_small_start/end (nur erste Pause für Rückwärtskompatibilität)
  IF jsonb_array_length(COALESCE(NEW.small_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_small_start := (NEW.small_pauses->0->>'start')::TIMESTAMPTZ;
    NEW.pause_small_end := (NEW.small_pauses->0->>'end')::TIMESTAMPTZ;
  ELSE
    NEW.pause_small_start := NULL;
    NEW.pause_small_end := NULL;
  END IF;

  -- Sync large_pauses → pause_large_start/end (nur erste Pause)
  IF jsonb_array_length(COALESCE(NEW.large_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_large_start := (NEW.large_pauses->0->>'start')::TIMESTAMPTZ;
    NEW.pause_large_end := (NEW.large_pauses->0->>'end')::TIMESTAMPTZ;
  ELSE
    NEW.pause_large_start := NULL;
    NEW.pause_large_end := NULL;
  END IF;

  -- Berechne Gesamtpausenzeit aus JSONB inkl. laufende Pausen (end=null → NOW())
  NEW.pause_small_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        COALESCE((pause->>'end')::TIMESTAMPTZ, NOW()) - 
        (pause->>'start')::TIMESTAMPTZ
      ))::NUMERIC / 60.0
    ), 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
  );

  NEW.pause_large_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        COALESCE((pause->>'end')::TIMESTAMPTZ, NOW()) - 
        (pause->>'start')::TIMESTAMPTZ
      ))::NUMERIC / 60.0
    ), 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;