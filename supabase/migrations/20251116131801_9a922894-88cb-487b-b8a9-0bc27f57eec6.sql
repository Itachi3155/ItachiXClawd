-- Drop den alten BEFORE UPDATE Trigger der mit dem AFTER Trigger konfligiert
DROP TRIGGER IF EXISTS update_work_session_hours_trigger ON public.work_sessions;
DROP FUNCTION IF EXISTS public.update_work_session_hours();