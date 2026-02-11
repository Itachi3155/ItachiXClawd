-- Aktualisiere alle Sessions nochmal um planned_hours zu setzen
DO $$
DECLARE
    session_record RECORD;
BEGIN
    FOR session_record IN 
        SELECT id FROM work_sessions 
        WHERE date >= '2025-10-01'
        ORDER BY date DESC
    LOOP
        UPDATE work_sessions 
        SET updated_at = NOW()
        WHERE id = session_record.id;
    END LOOP;
END $$;