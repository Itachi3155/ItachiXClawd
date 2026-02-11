-- Enable pg_cron extension for scheduled jobs
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule daily refresh of agent_work_summary at 01:00
SELECT cron.schedule(
  'refresh-agent-work-summary',
  '0 1 * * *',
  $$SELECT public.refresh_agent_work_summary()$$
);