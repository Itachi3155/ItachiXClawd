-- Remove obsolete materialized view
-- The view is no longer needed because:
-- 1. work_sessions now contains all necessary data via trigger
-- 2. Direct queries are faster and always up-to-date
-- 3. Eliminates maintenance overhead

DROP MATERIALIZED VIEW IF EXISTS public.agent_work_summary CASCADE;
DROP FUNCTION IF EXISTS public.refresh_agent_work_summary() CASCADE;