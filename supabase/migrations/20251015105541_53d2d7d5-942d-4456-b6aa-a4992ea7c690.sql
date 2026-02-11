-- Create table for single-day shift overrides
-- This allows swapping shifts for specific days without affecting the whole week
CREATE TABLE IF NOT EXISTS public.shift_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  shift_type TEXT NOT NULL,
  shift_start TIME NOT NULL,
  shift_end TIME NOT NULL,
  break_start TIME,
  break_end TIME,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(agent_id, date)
);

-- Enable RLS
ALTER TABLE public.shift_overrides ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "HR can manage all shift overrides"
ON public.shift_overrides
FOR ALL
TO authenticated
USING (is_hr())
WITH CHECK (is_hr());

CREATE POLICY "WMF can manage shift overrides for their project agents"
ON public.shift_overrides
FOR ALL
TO authenticated
USING (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "Agents can view their own shift overrides"
ON public.shift_overrides
FOR SELECT
TO authenticated
USING (
  agent_id IN (
    SELECT id FROM users WHERE auth_user_id = auth.uid()
  )
);

-- Trigger for updated_at
CREATE TRIGGER update_shift_overrides_updated_at
BEFORE UPDATE ON public.shift_overrides
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Index for performance
CREATE INDEX idx_shift_overrides_agent_date ON public.shift_overrides(agent_id, date);
CREATE INDEX idx_shift_overrides_date ON public.shift_overrides(date);