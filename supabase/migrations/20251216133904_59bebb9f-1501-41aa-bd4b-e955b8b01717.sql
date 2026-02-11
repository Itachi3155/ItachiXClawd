-- Create sick_requests table for the approval workflow
CREATE TABLE public.sick_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  wmf_feedback TEXT,
  approved_by UUID REFERENCES public.users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, date)
);

-- Enable RLS
ALTER TABLE public.sick_requests ENABLE ROW LEVEL SECURITY;

-- Agents can create their own sick requests
CREATE POLICY "Agents can create their own sick requests"
  ON public.sick_requests FOR INSERT
  WITH CHECK (agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

-- Agents can view their own sick requests
CREATE POLICY "Agents can view their own sick requests"
  ON public.sick_requests FOR SELECT
  USING (agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

-- Agents can delete their pending sick requests
CREATE POLICY "Agents can delete pending sick requests"
  ON public.sick_requests FOR DELETE
  USING (
    agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid())
    AND status = 'pending'
  );

-- HR can manage all sick requests
CREATE POLICY "HR can manage all sick requests"
  ON public.sick_requests FOR ALL
  USING (is_hr());

-- WMF can view and manage sick requests for their projects
CREATE POLICY "WMF can manage sick requests for their projects"
  ON public.sick_requests FOR ALL
  USING (is_wmf_for_project(project_id));

-- Teamleaders can view sick requests for their projects
CREATE POLICY "Teamleaders can view sick requests for their projects"
  ON public.sick_requests FOR SELECT
  USING (is_teamleader_for_project(project_id));

-- Create index for performance
CREATE INDEX idx_sick_requests_agent_id ON public.sick_requests(agent_id);
CREATE INDEX idx_sick_requests_project_id ON public.sick_requests(project_id);
CREATE INDEX idx_sick_requests_status ON public.sick_requests(status);
CREATE INDEX idx_sick_requests_date ON public.sick_requests(date);