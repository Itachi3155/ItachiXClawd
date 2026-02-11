-- Migration: Alte Pausenspalten wieder hinzufügen für Rückwärtskompatibilität
-- Schritt 1: Spalten hinzufügen
ALTER TABLE work_sessions
ADD COLUMN IF NOT EXISTS pause_small_start TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS pause_small_end TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS pause_large_start TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS pause_large_end TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS pause_small_total_minutes INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS pause_large_total_minutes INTEGER DEFAULT 0;

-- Schritt 2: Daten aus JSONB in alte Spalten migrieren
UPDATE work_sessions
SET 
  pause_small_start = CASE 
    WHEN jsonb_array_length(COALESCE(small_pauses, '[]'::jsonb)) > 0 
    THEN (small_pauses->0->>'start')::TIMESTAMP WITH TIME ZONE
    ELSE NULL
  END,
  pause_small_end = CASE 
    WHEN jsonb_array_length(COALESCE(small_pauses, '[]'::jsonb)) > 0 
    THEN (small_pauses->0->>'end')::TIMESTAMP WITH TIME ZONE
    ELSE NULL
  END,
  pause_large_start = CASE 
    WHEN jsonb_array_length(COALESCE(large_pauses, '[]'::jsonb)) > 0 
    THEN (large_pauses->0->>'start')::TIMESTAMP WITH TIME ZONE
    ELSE NULL
  END,
  pause_large_end = CASE 
    WHEN jsonb_array_length(COALESCE(large_pauses, '[]'::jsonb)) > 0 
    THEN (large_pauses->0->>'end')::TIMESTAMP WITH TIME ZONE
    ELSE NULL
  END,
  pause_small_total_minutes = (
    SELECT COALESCE(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMP WITH TIME ZONE - 
        (pause->>'start')::TIMESTAMP WITH TIME ZONE
      )) / 60
    ), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(small_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  ),
  pause_large_total_minutes = (
    SELECT COALESCE(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMP WITH TIME ZONE - 
        (pause->>'start')::TIMESTAMP WITH TIME ZONE
      )) / 60
    ), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(large_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  )
WHERE small_pauses IS NOT NULL OR large_pauses IS NOT NULL;

-- Schritt 3: Trigger-Funktion für Synchronisation JSONB → alte Spalten
CREATE OR REPLACE FUNCTION sync_pause_fields_from_jsonb()
RETURNS TRIGGER AS $$
BEGIN
  -- Sync small_pauses → pause_small_start/end
  IF jsonb_array_length(COALESCE(NEW.small_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_small_start := (NEW.small_pauses->0->>'start')::TIMESTAMP WITH TIME ZONE;
    NEW.pause_small_end := (NEW.small_pauses->0->>'end')::TIMESTAMP WITH TIME ZONE;
  ELSE
    NEW.pause_small_start := NULL;
    NEW.pause_small_end := NULL;
  END IF;

  -- Sync large_pauses → pause_large_start/end
  IF jsonb_array_length(COALESCE(NEW.large_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_large_start := (NEW.large_pauses->0->>'start')::TIMESTAMP WITH TIME ZONE;
    NEW.pause_large_end := (NEW.large_pauses->0->>'end')::TIMESTAMP WITH TIME ZONE;
  ELSE
    NEW.pause_large_start := NULL;
    NEW.pause_large_end := NULL;
  END IF;

  -- Berechne total_minutes aus JSONB
  NEW.pause_small_total_minutes := (
    SELECT COALESCE(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMP WITH TIME ZONE - 
        (pause->>'start')::TIMESTAMP WITH TIME ZONE
      )) / 60
    ), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  );

  NEW.pause_large_total_minutes := (
    SELECT COALESCE(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMP WITH TIME ZONE - 
        (pause->>'start')::TIMESTAMP WITH TIME ZONE
      )) / 60
    ), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger aktivieren
DROP TRIGGER IF EXISTS sync_pause_fields_trigger ON work_sessions;
CREATE TRIGGER sync_pause_fields_trigger
  BEFORE INSERT OR UPDATE ON work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION sync_pause_fields_from_jsonb();