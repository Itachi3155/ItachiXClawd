-- Force re-trigger für alle work_sessions ab 1. Oktober 2025
UPDATE work_sessions 
SET updated_at = now()
WHERE date >= '2025-10-01';