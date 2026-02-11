-- Aktualisiere alle work_sessions um planned_hours neu zu berechnen
-- Dies triggert die calculate_work_hours() Funktion für jede Session
DO $$
DECLARE
    session_record RECORD;
BEGIN
    FOR session_record IN 
        SELECT id FROM work_sessions 
        WHERE date >= '2025-09-01'
        ORDER BY date DESC
    LOOP
        UPDATE work_sessions 
        SET updated_at = NOW()
        WHERE id = session_record.id;
    END LOOP;
END $$;