-- Phase 2: Create auto_logout_warnings table
CREATE TABLE IF NOT EXISTS public.auto_logout_warnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.work_sessions(id) ON DELETE CASCADE,
  warning_sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  warning_type TEXT NOT NULL CHECK (warning_type IN ('shift_overtime', 'absolute_limit')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(session_id, warning_type)
);

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_auto_logout_warnings_session_id ON public.auto_logout_warnings(session_id);

-- Enable RLS
ALTER TABLE public.auto_logout_warnings ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "HR can view all warnings"
  ON public.auto_logout_warnings
  FOR SELECT
  USING (is_hr());

CREATE POLICY "WMF can view warnings for their projects"
  ON public.auto_logout_warnings
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.work_sessions ws
      JOIN public.project_wmf pw ON ws.project_id = pw.project_id
      JOIN public.users u ON pw.wmf_id = u.id
      WHERE ws.id = auto_logout_warnings.session_id
      AND u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "Teamleader can view warnings for their agents"
  ON public.auto_logout_warnings
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.work_sessions ws
      JOIN public.project_agents pa ON ws.agent_id = pa.agent_id
      JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
      JOIN public.users u ON pt.teamleader_id = u.id
      WHERE ws.id = auto_logout_warnings.session_id
      AND u.auth_user_id = auth.uid()
    )
  );

-- Phase 5: Update Cron Job to run every 5 minutes
SELECT cron.unschedule('auto-logout-stale-sessions');

SELECT cron.schedule(
  'auto-logout-stale-sessions',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url:='https://mojywttqacdbsqlnjvea.supabase.co/functions/v1/auto-logout-stale-sessions',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vanl3dHRxYWNkYnNxbG5qdmVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNDU5NjEsImV4cCI6MjA3MTYyMTk2MX0.luq9rgpqLWcBpBGD-bJ8qQTbuz0LUyGbW03ABP6n3Ns"}'::jsonb,
    body:=concat('{"time": "', now(), '"}')::jsonb
  ) as request_id;
  $$
);