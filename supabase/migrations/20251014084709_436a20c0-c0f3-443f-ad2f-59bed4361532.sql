-- Add new columns to store multiple pauses as JSONB array
ALTER TABLE work_sessions 
ADD COLUMN IF NOT EXISTS small_pauses JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS large_pauses JSONB DEFAULT '[]'::jsonb;

-- Update existing data: migrate old pause data to new format
UPDATE work_sessions 
SET small_pauses = 
  CASE 
    WHEN pause_small_start IS NOT NULL AND pause_small_end IS NOT NULL THEN
      jsonb_build_array(
        jsonb_build_object(
          'start', pause_small_start,
          'end', pause_small_end,
          'duration_minutes', pause_small_total_minutes
        )
      )
    ELSE '[]'::jsonb
  END
WHERE pause_small_start IS NOT NULL;

UPDATE work_sessions 
SET large_pauses = 
  CASE 
    WHEN pause_large_start IS NOT NULL AND pause_large_end IS NOT NULL THEN
      jsonb_build_array(
        jsonb_build_object(
          'start', pause_large_start,
          'end', pause_large_end,
          'duration_minutes', 30
        )
      )
    ELSE '[]'::jsonb
  END
WHERE pause_large_start IS NOT NULL;

-- Keep old columns for backwards compatibility but they won't be used
COMMENT ON COLUMN work_sessions.small_pauses IS 'Array of small pause objects with start, end, and duration_minutes';
COMMENT ON COLUMN work_sessions.large_pauses IS 'Array of large pause objects with start, end, and duration_minutes';