-- Add 'finished' status to work_sessions allowed values
-- This allows auto-logout functions to mark sessions as finished

ALTER TABLE work_sessions 
DROP CONSTRAINT IF EXISTS work_sessions_status_check;

ALTER TABLE work_sessions 
ADD CONSTRAINT work_sessions_status_check 
CHECK (status IN (
  'working',
  'logged_in',
  'pause_small',
  'paused_small',
  'small_pause',
  'pause_large',
  'paused_large',
  'large_pause',
  'finished',
  'logged_out'
));

COMMENT ON CONSTRAINT work_sessions_status_check ON work_sessions IS 
'Allowed status values including finished for auto-logout functionality';