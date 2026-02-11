-- Create ENUM type for shift swap status
CREATE TYPE shift_swap_status AS ENUM (
  'pending',
  'approved_by_target',
  'approved_by_wmf',
  'rejected',
  'cancelled'
);

-- Create shift_swap_requests table
CREATE TABLE public.shift_swap_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requester_shift_id UUID NOT NULL REFERENCES public.shift_assignments(id) ON DELETE CASCADE,
  target_shift_id UUID NOT NULL REFERENCES public.shift_assignments(id) ON DELETE CASCADE,
  status shift_swap_status NOT NULL DEFAULT 'pending',
  requester_message TEXT,
  target_response TEXT,
  wmf_response TEXT,
  approved_by_wmf_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  
  -- Constraints
  CONSTRAINT different_agents CHECK (requester_agent_id != target_agent_id),
  CONSTRAINT different_shifts CHECK (requester_shift_id != target_shift_id)
);

-- Create indexes for performance
CREATE INDEX idx_shift_swap_requests_requester ON public.shift_swap_requests(requester_agent_id);
CREATE INDEX idx_shift_swap_requests_target ON public.shift_swap_requests(target_agent_id);
CREATE INDEX idx_shift_swap_requests_status ON public.shift_swap_requests(status);
CREATE INDEX idx_shift_swap_requests_status_created ON public.shift_swap_requests(status, created_at);

-- Create trigger for updated_at
CREATE TRIGGER update_shift_swap_requests_updated_at
  BEFORE UPDATE ON public.shift_swap_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE public.shift_swap_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Agents can create swap requests
CREATE POLICY "Agents can create swap requests"
  ON public.shift_swap_requests
  FOR INSERT
  WITH CHECK (
    requester_agent_id IN (
      SELECT id FROM public.users WHERE auth_user_id = auth.uid()
    )
  );

-- RLS Policy: Agents can view and update their own swap requests
CREATE POLICY "Agents can view and update their own swap requests"
  ON public.shift_swap_requests
  FOR ALL
  USING (
    requester_agent_id IN (
      SELECT id FROM public.users WHERE auth_user_id = auth.uid()
    )
  );

-- RLS Policy: Agents can view swap requests targeting them
CREATE POLICY "Agents can view swap requests targeting them"
  ON public.shift_swap_requests
  FOR SELECT
  USING (
    target_agent_id IN (
      SELECT id FROM public.users WHERE auth_user_id = auth.uid()
    )
  );

-- RLS Policy: Target agents can respond to swap requests
CREATE POLICY "Target agents can respond to swap requests"
  ON public.shift_swap_requests
  FOR UPDATE
  USING (
    target_agent_id IN (
      SELECT id FROM public.users WHERE auth_user_id = auth.uid()
    ) AND status = 'pending'
  )
  WITH CHECK (
    target_agent_id IN (
      SELECT id FROM public.users WHERE auth_user_id = auth.uid()
    )
  );

-- RLS Policy: WMF can view swap requests for their projects
CREATE POLICY "WMF can view swap requests for their projects"
  ON public.shift_swap_requests
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.shift_assignments sa
      JOIN public.shift_plans sp ON sa.shift_id = sp.id
      JOIN public.project_wmf pw ON sp.project_id = pw.project_id
      JOIN public.users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
      AND (sa.id = shift_swap_requests.requester_shift_id 
           OR sa.id = shift_swap_requests.target_shift_id)
    )
  );

-- RLS Policy: WMF can approve or reject swap requests for their projects
CREATE POLICY "WMF can approve or reject swap requests for their projects"
  ON public.shift_swap_requests
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.shift_assignments sa
      JOIN public.shift_plans sp ON sa.shift_id = sp.id
      JOIN public.project_wmf pw ON sp.project_id = pw.project_id
      JOIN public.users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
      AND (sa.id = shift_swap_requests.requester_shift_id 
           OR sa.id = shift_swap_requests.target_shift_id)
    ) AND status = 'approved_by_target'
  );

-- RLS Policy: HR can view all swap requests
CREATE POLICY "HR can view all swap requests"
  ON public.shift_swap_requests
  FOR SELECT
  USING (is_hr());

-- RLS Policy: HR can manage all swap requests
CREATE POLICY "HR can manage all swap requests"
  ON public.shift_swap_requests
  FOR ALL
  USING (is_hr());