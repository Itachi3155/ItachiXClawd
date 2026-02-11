-- Add work_days array to weekly_schedules for flexible work week configuration
-- This allows agents to work on any combination of days including Sunday
-- Default is Monday-Saturday (1-6), but can be customized per agent

ALTER TABLE public.weekly_schedules 
ADD COLUMN work_days INTEGER[] DEFAULT '{1,2,3,4,5,6}';

COMMENT ON COLUMN public.weekly_schedules.work_days IS 'Array of weekday numbers (0=Sunday, 1=Monday, ..., 6=Saturday) when agent is scheduled to work. Allows flexible work weeks including weekend shifts and overtime planning.';