-- Bestehende CHECK constraint entfernen
ALTER TABLE work_sessions DROP CONSTRAINT IF EXISTS work_sessions_status_check;

-- Neue CHECK constraint mit absent_no_show hinzufuegen
ALTER TABLE work_sessions ADD CONSTRAINT work_sessions_status_check 
CHECK (status = ANY (ARRAY[
  'working'::text, 
  'logged_in'::text, 
  'pause_small'::text, 
  'paused_small'::text, 
  'small_pause'::text, 
  'pause_large'::text, 
  'paused_large'::text, 
  'large_pause'::text, 
  'finished'::text, 
  'logged_out'::text,
  'absent_no_show'::text
]));