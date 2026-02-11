-- SCHRITT 1.1: Datenbank-Bereinigung - Work Sessions
-- Migriere alte Pausendaten zu JSONB Arrays bevor wir die Spalten löschen

-- 1. Migriere bestehende kleine Pausen zu JSONB
UPDATE work_sessions
SET small_pauses = 
  CASE 
    WHEN pause_small_start IS NOT NULL AND pause_small_end IS NOT NULL THEN
      small_pauses || jsonb_build_array(
        jsonb_build_object(
          'start', pause_small_start,
          'end', pause_small_end
        )
      )
    ELSE small_pauses
  END
WHERE pause_small_start IS NOT NULL;

-- 2. Migriere bestehende große Pausen zu JSONB
UPDATE work_sessions
SET large_pauses = 
  CASE 
    WHEN pause_large_start IS NOT NULL AND pause_large_end IS NOT NULL THEN
      large_pauses || jsonb_build_array(
        jsonb_build_object(
          'start', pause_large_start,
          'end', pause_large_end
        )
      )
    ELSE large_pauses
  END
WHERE pause_large_start IS NOT NULL;

-- 3. Lösche alte Pausenspalten
ALTER TABLE work_sessions DROP COLUMN IF EXISTS pause_small_start;
ALTER TABLE work_sessions DROP COLUMN IF EXISTS pause_small_end;
ALTER TABLE work_sessions DROP COLUMN IF EXISTS pause_large_start;
ALTER TABLE work_sessions DROP COLUMN IF EXISTS pause_large_end;
ALTER TABLE work_sessions DROP COLUMN IF EXISTS pause_small_total_minutes;
ALTER TABLE work_sessions DROP COLUMN IF EXISTS pause_large_total_minutes;

-- 4. Stelle sicher dass JSONB Arrays Default-Werte haben
ALTER TABLE work_sessions 
  ALTER COLUMN small_pauses SET DEFAULT '[]'::jsonb,
  ALTER COLUMN large_pauses SET DEFAULT '[]'::jsonb;

-- 5. Setze NULL-Werte zu leeren Arrays
UPDATE work_sessions 
SET small_pauses = '[]'::jsonb 
WHERE small_pauses IS NULL;

UPDATE work_sessions 
SET large_pauses = '[]'::jsonb 
WHERE large_pauses IS NULL;