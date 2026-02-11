-- Add shift_start and shift_end columns to weekly_schedules table for manual shifts
ALTER TABLE public.weekly_schedules 
ADD COLUMN IF NOT EXISTS shift_start TIME,
ADD COLUMN IF NOT EXISTS shift_end TIME;

-- Update the shift_type to allow 'manuell' as a valid option
COMMENT ON COLUMN public.weekly_schedules.shift_type IS 'Shift type: frueh, mittel, spaet, or manuell';