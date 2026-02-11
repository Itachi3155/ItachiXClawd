-- Add RLS policy for WMF to manage weekly schedules for their project agents
CREATE POLICY "WMF can manage schedules for their project agents"
ON public.weekly_schedules
FOR ALL
USING (
  -- WMF can manage schedules for agents in projects they're assigned to
  agent_id IN (
    SELECT pa.agent_id
    FROM public.project_agents pa
    JOIN public.project_wmf pw ON pa.project_id = pw.project_id
    JOIN public.users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  -- Same check for inserts/updates
  agent_id IN (
    SELECT pa.agent_id
    FROM public.project_agents pa
    JOIN public.project_wmf pw ON pa.project_id = pw.project_id
    JOIN public.users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);