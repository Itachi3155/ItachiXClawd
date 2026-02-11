-- Add cumulative pause tracking columns to work_sessions
ALTER TABLE public.work_sessions 
ADD COLUMN IF NOT EXISTS pause_small_total_minutes integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS pause_large_total_minutes integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS current_pause_start timestamp with time zone DEFAULT NULL;

-- Update existing sessions to calculate totals from existing pause data
UPDATE public.work_sessions 
SET 
  pause_small_total_minutes = CASE 
    WHEN pause_small_start IS NOT NULL AND pause_small_end IS NOT NULL 
    THEN EXTRACT(EPOCH FROM (pause_small_end - pause_small_start)) / 60
    ELSE 0
  END,
  pause_large_total_minutes = CASE 
    WHEN pause_large_start IS NOT NULL AND pause_large_end IS NOT NULL 
    THEN EXTRACT(EPOCH FROM (pause_large_end - pause_large_start)) / 60
    ELSE 0
  END
WHERE (pause_small_start IS NOT NULL OR pause_large_start IS NOT NULL);