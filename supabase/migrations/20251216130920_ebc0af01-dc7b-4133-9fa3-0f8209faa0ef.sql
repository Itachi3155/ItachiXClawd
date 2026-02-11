-- Add planned large break columns to weekly_schedules
ALTER TABLE public.weekly_schedules
ADD COLUMN planned_large_break_start time without time zone,
ADD COLUMN planned_large_break_duration integer DEFAULT 30;

-- Add comment for documentation
COMMENT ON COLUMN public.weekly_schedules.planned_large_break_start IS 'Planned start time for large unpaid break';
COMMENT ON COLUMN public.weekly_schedules.planned_large_break_duration IS 'Duration of planned large break in minutes';