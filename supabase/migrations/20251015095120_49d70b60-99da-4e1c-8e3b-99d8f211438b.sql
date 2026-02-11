-- Update the check constraint to allow Sunday (7) as day_off
-- This enables 6-day work weeks (Monday-Saturday) with Sunday off

ALTER TABLE public.weekly_schedules 
DROP CONSTRAINT IF EXISTS weekly_schedules_day_off_check;

ALTER TABLE public.weekly_schedules 
ADD CONSTRAINT weekly_schedules_day_off_check 
CHECK (day_off >= 1 AND day_off <= 7);