-- Aktualisiere alle work_sessions mit neuer Berechnung basierend auf Arbeitsvertrag
UPDATE work_sessions
SET updated_at = now()
WHERE date >= '2025-10-01';