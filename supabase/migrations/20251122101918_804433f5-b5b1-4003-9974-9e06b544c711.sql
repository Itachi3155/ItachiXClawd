-- Fix: Lösche ungültige große Pause vom 14.11.2025
-- Session ID: 96c8425b-07c4-4039-92b4-979299bcc486

UPDATE work_sessions
SET large_pauses = '[]'::jsonb
WHERE id = '96c8425b-07c4-4039-92b4-979299bcc486';

-- Trigger Neuberechnung durch Update von updated_at
UPDATE work_sessions
SET updated_at = NOW()
WHERE id = '96c8425b-07c4-4039-92b4-979299bcc486';