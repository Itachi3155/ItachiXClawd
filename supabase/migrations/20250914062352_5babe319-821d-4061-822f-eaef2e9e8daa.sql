-- Fix the check constraint to allow 'manuell' as a valid shift_type
ALTER TABLE public.weekly_schedules 
DROP CONSTRAINT IF EXISTS weekly_schedules_shift_type_check;

-- Add new constraint that includes 'manuell'
ALTER TABLE public.weekly_schedules 
ADD CONSTRAINT weekly_schedules_shift_type_check 
CHECK (shift_type IN ('frueh', 'mittel', 'spaet', 'manuell'));