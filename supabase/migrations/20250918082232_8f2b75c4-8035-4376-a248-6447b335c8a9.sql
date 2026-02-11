-- Fix function search path security issues
ALTER FUNCTION public.get_current_work_session(UUID) SET search_path = public;
ALTER FUNCTION public.calculate_vacation_accrual(UUID) SET search_path = public;
ALTER FUNCTION public.update_all_vacation_accruals() SET search_path = public;
ALTER FUNCTION public.get_agents_for_teamleader() SET search_path = public;