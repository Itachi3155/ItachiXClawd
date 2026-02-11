-- Migration: Normalize all shift_type values to German (Großschreibung)
-- Ziel: Frühschicht, Mittelschicht, Spätschicht

-- 1. Update weekly_schedules table
UPDATE weekly_schedules 
SET shift_type = 'Frühschicht'
WHERE LOWER(shift_type) IN ('frühschicht', 'frueh', 'früh', 'fruehschicht');

UPDATE weekly_schedules 
SET shift_type = 'Mittelschicht'
WHERE LOWER(shift_type) IN ('mittelschicht', 'mittel');

UPDATE weekly_schedules 
SET shift_type = 'Spätschicht'
WHERE LOWER(shift_type) IN ('spätschicht', 'spaet', 'spät', 'spaetschicht');

UPDATE weekly_schedules 
SET shift_type = 'Teilzeit'
WHERE LOWER(shift_type) = 'teilzeit';

UPDATE weekly_schedules 
SET shift_type = 'Teilzeit_4h'
WHERE LOWER(shift_type) IN ('teilzeit_4h', 'teilzeit 4h');

UPDATE weekly_schedules 
SET shift_type = 'Teilzeit_6h'
WHERE LOWER(shift_type) IN ('teilzeit_6h', 'teilzeit 6h');

UPDATE weekly_schedules 
SET shift_type = 'Nachtschicht'
WHERE LOWER(shift_type) IN ('nacht', 'nachtschicht');

UPDATE weekly_schedules 
SET shift_type = 'Wochenende'
WHERE LOWER(shift_type) IN ('wochenende', 'weekend');

UPDATE weekly_schedules 
SET shift_type = 'Manuell'
WHERE LOWER(shift_type) = 'manuell';

UPDATE weekly_schedules 
SET shift_type = 'Frei'
WHERE LOWER(shift_type) = 'frei';

UPDATE weekly_schedules 
SET shift_type = 'Krank'
WHERE LOWER(shift_type) = 'krank';

UPDATE weekly_schedules 
SET shift_type = 'Urlaub'
WHERE LOWER(shift_type) = 'urlaub';

UPDATE weekly_schedules 
SET shift_type = 'Nicht_geplant'
WHERE LOWER(shift_type) IN ('nicht_geplant', 'nicht geplant', 'nicht-geplant');

-- 2. Update shift_overrides table
UPDATE shift_overrides 
SET shift_type = 'Frühschicht'
WHERE LOWER(shift_type) LIKE '%früh%' OR LOWER(shift_type) = 'frueh';

UPDATE shift_overrides 
SET shift_type = 'Mittelschicht'
WHERE LOWER(shift_type) LIKE '%mittel%';

UPDATE shift_overrides 
SET shift_type = 'Spätschicht'
WHERE LOWER(shift_type) LIKE '%spät%' OR LOWER(shift_type) = 'spaet';

UPDATE shift_overrides 
SET shift_type = 'Teilzeit'
WHERE LOWER(shift_type) = 'teilzeit';

UPDATE shift_overrides 
SET shift_type = 'Nachtschicht'
WHERE LOWER(shift_type) IN ('nacht', 'nachtschicht');

UPDATE shift_overrides 
SET shift_type = 'Wochenende'
WHERE LOWER(shift_type) IN ('wochenende', 'weekend');

UPDATE shift_overrides 
SET shift_type = 'Manuell'
WHERE LOWER(shift_type) = 'manuell';

UPDATE shift_overrides 
SET shift_type = 'Frei'
WHERE LOWER(shift_type) = 'frei';

UPDATE shift_overrides 
SET shift_type = 'Krank'
WHERE LOWER(shift_type) = 'krank';

UPDATE shift_overrides 
SET shift_type = 'Urlaub'
WHERE LOWER(shift_type) = 'urlaub';

-- 3. Special handling for weekend combinations
UPDATE shift_overrides 
SET shift_type = 'Wochenende_Früh'
WHERE shift_type LIKE '%Samstag%' AND (LOWER(shift_type) LIKE '%früh%' OR LOWER(shift_type) LIKE '%frueh%');

UPDATE shift_overrides 
SET shift_type = 'Wochenende_Spät'
WHERE shift_type LIKE '%Samstag%' AND (LOWER(shift_type) LIKE '%spät%' OR LOWER(shift_type) LIKE '%spaet%');

-- 4. Verification
DO $$
DECLARE
  weekly_count INTEGER;
  override_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO weekly_count
  FROM weekly_schedules 
  WHERE shift_type NOT IN (
    'Frühschicht', 'Mittelschicht', 'Spätschicht', 
    'Teilzeit', 'Teilzeit_4h', 'Teilzeit_6h',
    'Nachtschicht', 'Wochenende', 'Wochenende_Früh', 'Wochenende_Spät',
    'Manuell', 'Frei', 'Krank', 'Urlaub', 'Nicht_geplant'
  );
  
  SELECT COUNT(*) INTO override_count
  FROM shift_overrides 
  WHERE shift_type NOT IN (
    'Frühschicht', 'Mittelschicht', 'Spätschicht', 
    'Teilzeit', 'Teilzeit_4h', 'Teilzeit_6h',
    'Nachtschicht', 'Wochenende', 'Wochenende_Früh', 'Wochenende_Spät',
    'Manuell', 'Frei', 'Krank', 'Urlaub', 'Nicht_geplant'
  );
  
  RAISE NOTICE '=== Normalisierung abgeschlossen ===';
  RAISE NOTICE 'Weekly schedules mit alten Typen: %', weekly_count;
  RAISE NOTICE 'Shift overrides mit alten Typen: %', override_count;
  
  IF weekly_count > 0 OR override_count > 0 THEN
    RAISE WARNING 'Es gibt noch % Einträge mit alten Schichttypen!', (weekly_count + override_count);
  ELSE
    RAISE NOTICE 'Alle Schichttypen erfolgreich normalisiert!';
  END IF;
END $$;