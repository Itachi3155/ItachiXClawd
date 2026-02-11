-- Fix function search_path for all public functions missing it
-- This prevents potential SQL injection via schema hijacking
-- Using ALTER FUNCTION to preserve existing function behavior

-- 1. calculate_planned_hours_from_shift_type
ALTER FUNCTION public.calculate_planned_hours_from_shift_type(text) SET search_path = public;

-- 2. calculate_work_hours
ALTER FUNCTION public.calculate_work_hours() SET search_path = public;

-- 3. get_pause_history
ALTER FUNCTION public.get_pause_history(uuid) SET search_path = public;

-- 4. get_shift_times
ALTER FUNCTION public.get_shift_times(text) SET search_path = public;

-- 5. get_team_work_summary
ALTER FUNCTION public.get_team_work_summary(date, date) SET search_path = public;

-- 6. get_weekly_schedule_coverage_status
ALTER FUNCTION public.get_weekly_schedule_coverage_status(uuid, date) SET search_path = public;

-- 7. prevent_logout_during_active_pause
ALTER FUNCTION public.prevent_logout_during_active_pause() SET search_path = public;

-- 8. set_work_session_updated_at
ALTER FUNCTION public.set_work_session_updated_at() SET search_path = public;

-- 9. sync_pause_fields_from_jsonb
ALTER FUNCTION public.sync_pause_fields_from_jsonb() SET search_path = public;

-- 10. update_shift_plans_timestamp
ALTER FUNCTION public.update_shift_plans_timestamp() SET search_path = public;

-- 11. update_updated_at_column
ALTER FUNCTION public.update_updated_at_column() SET search_path = public;

-- 12. update_weekly_schedules_modified_at
ALTER FUNCTION public.update_weekly_schedules_modified_at() SET search_path = public;