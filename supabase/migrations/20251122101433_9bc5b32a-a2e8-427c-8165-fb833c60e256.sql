-- Fix Session vom 14.11.2025: Schließe aktive Pausen
-- Schritt 1: Repariere die defekte Session
DO $$
DECLARE
  v_session_id UUID;
  v_end_time TIMESTAMPTZ;
BEGIN
  -- Finde die Session vom 14.11.2025 mit aktiver Pause
  SELECT id, end_time INTO v_session_id, v_end_time
  FROM work_sessions
  WHERE date = '2025-11-14'
    AND status = 'finished'
    AND end_time IS NOT NULL
    AND large_pauses IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(large_pauses) AS pause
      WHERE pause->>'end' IS NULL
    )
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    -- Schließe alle offenen Pausen mit end_time
    UPDATE work_sessions
    SET 
      small_pauses = (
        SELECT COALESCE(jsonb_agg(
          CASE 
            WHEN pause->>'end' IS NULL 
            THEN jsonb_set(pause, '{end}', to_jsonb(v_end_time::text))
            ELSE pause
          END
        ), '[]'::jsonb)
        FROM jsonb_array_elements(COALESCE(small_pauses, '[]'::jsonb)) AS pause
      ),
      large_pauses = (
        SELECT COALESCE(jsonb_agg(
          CASE 
            WHEN pause->>'end' IS NULL 
            THEN jsonb_set(pause, '{end}', to_jsonb(v_end_time::text))
            ELSE pause
          END
        ), '[]'::jsonb)
        FROM jsonb_array_elements(COALESCE(large_pauses, '[]'::jsonb)) AS pause
      ),
      updated_at = NOW()
    WHERE id = v_session_id;

    RAISE NOTICE 'Session % repariert', v_session_id;
  END IF;
END $$;

-- Schritt 2: Verbessere den Trigger um aktive Pausen zu berücksichtigen
CREATE OR REPLACE FUNCTION public.sync_pause_fields_from_jsonb()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
BEGIN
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

-- Neuberechnung für alle Sessions mit aktiven Pausen triggern
UPDATE work_sessions
SET updated_at = NOW()
WHERE date >= '2025-11-01'
  AND (
    EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(small_pauses, '[]'::jsonb)) AS pause
      WHERE pause->>'end' IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(large_pauses, '[]'::jsonb)) AS pause
      WHERE pause->>'end' IS NULL
    )
  );