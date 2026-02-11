-- Fix invalid pauses for 2025-11-14 session and add validation for future sessions

-- Step 1: Clean up invalid pauses for the specific session from 2025-11-14
UPDATE work_sessions
SET 
  small_pauses = '[]'::jsonb,
  large_pauses = COALESCE(large_pauses, '[]'::jsonb)
WHERE id = '96c8425b-07c4-4039-92b4-979299bcc486'
  AND date = '2025-11-14';

-- Step 2: Trigger recalculation for the fixed session
SELECT calculate_work_hours('96c8425b-07c4-4039-92b4-979299bcc486');

-- Step 3: Update the sync trigger to automatically filter invalid pauses
CREATE OR REPLACE FUNCTION public.sync_pause_fields_from_jsonb()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
BEGIN
  -- Auto-Filter: Entferne Pausen die NACH end_time starten (ungültige Pausen)
  IF NEW.end_time IS NOT NULL THEN
    -- Filtere kleine Pausen: Nur behalten wenn start < end_time
    NEW.small_pauses := (
      SELECT COALESCE(jsonb_agg(pause), '[]'::jsonb)
      FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
      WHERE (pause->>'start')::TIMESTAMPTZ < NEW.end_time
    );
    
    -- Filtere große Pausen: Nur behalten wenn start < end_time
    NEW.large_pauses := (
      SELECT COALESCE(jsonb_agg(pause), '[]'::jsonb)
      FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
      WHERE (pause->>'start')::TIMESTAMPTZ < NEW.end_time
    );
  END IF;

  -- Auto-Close offene Pausen beim Ausstempeln
  IF NEW.end_time IS NOT NULL AND (OLD.end_time IS NULL OR OLD.end_time IS DISTINCT FROM NEW.end_time) THEN
    -- Schließe alle offenen kleine Pausen
    NEW.small_pauses := (
      SELECT COALESCE(jsonb_agg(
        CASE 
          WHEN pause->>'end' IS NULL 
          THEN jsonb_set(pause, '{end}', to_jsonb(NEW.end_time::text))
          ELSE pause
        END
      ), '[]'::jsonb)
      FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
    );
    
    -- Schließe alle offenen große Pausen
    NEW.large_pauses := (
      SELECT COALESCE(jsonb_agg(
        CASE 
          WHEN pause->>'end' IS NULL 
          THEN jsonb_set(pause, '{end}', to_jsonb(NEW.end_time::text))
          ELSE pause
        END
      ), '[]'::jsonb)
      FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
    );
  END IF;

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

  -- Berechne Gesamtpausenzeit aus JSONB inkl. laufende Pausen
  -- Für aktive Pausen (end=null): Nutze end_time falls finished, sonst NOW()
  NEW.pause_small_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        COALESCE(
          (pause->>'end')::TIMESTAMPTZ,
          LEAST(COALESCE(NEW.end_time, NOW()), NOW())
        ) - (pause->>'start')::TIMESTAMPTZ
      ))::NUMERIC / 60.0
    ), 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
  );

  NEW.pause_large_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        COALESCE(
          (pause->>'end')::TIMESTAMPTZ,
          LEAST(COALESCE(NEW.end_time, NOW()), NOW())
        ) - (pause->>'start')::TIMESTAMPTZ
      ))::NUMERIC / 60.0
    ), 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
  );

  RETURN NEW;
END;
$function$;