-- Create table for salary/payroll data
CREATE TABLE public.salary_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  month DATE NOT NULL, -- First day of the month
  base_salary NUMERIC NOT NULL DEFAULT 0,
  bonuses JSONB NOT NULL DEFAULT '[]'::jsonb, -- Array of bonus amounts
  total_salary NUMERIC NOT NULL DEFAULT 0, -- Calculated in application
  uploaded_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, month)
);

-- Enable RLS
ALTER TABLE public.salary_entries ENABLE ROW LEVEL SECURITY;

-- Agents can view their own salary entries
CREATE POLICY "Agents can view their own salary entries"
ON public.salary_entries
FOR SELECT
USING (agent_id IN (
  SELECT id FROM users WHERE auth_user_id = auth.uid()
));

-- Teamleaders can manage salary entries for their project agents
CREATE POLICY "Teamleaders can manage salary entries for their agents"
ON public.salary_entries
FOR ALL
USING (agent_id IN (
  SELECT pa.agent_id
  FROM project_agents pa
  JOIN project_teamleaders pt ON pa.project_id = pt.project_id
  JOIN users u ON pt.teamleader_id = u.id
  WHERE u.auth_user_id = auth.uid()
));

-- HR can manage all salary entries
CREATE POLICY "HR can manage all salary entries"
ON public.salary_entries
FOR ALL
USING (is_hr());

-- WMF can view salary entries for their project agents
CREATE POLICY "WMF can view salary entries for their projects"
ON public.salary_entries
FOR SELECT
USING (agent_id IN (
  SELECT pa.agent_id
  FROM project_agents pa
  JOIN project_wmf pw ON pa.project_id = pw.project_id
  JOIN users u ON pw.wmf_id = u.id
  WHERE u.auth_user_id = auth.uid()
));

-- Add trigger for updated_at
CREATE TRIGGER update_salary_entries_updated_at
BEFORE UPDATE ON public.salary_entries
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();