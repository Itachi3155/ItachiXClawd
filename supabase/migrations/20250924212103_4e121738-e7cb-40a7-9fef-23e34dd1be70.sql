-- Create feedback table for quality feedback system
CREATE TABLE public.feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL,
  teamleader_id UUID NOT NULL,
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_score INTEGER NOT NULL,
  strengths TEXT,
  improvement TEXT,
  next_steps TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- Create policies for feedback access
CREATE POLICY "Agents can view their own feedback" 
ON public.feedback 
FOR SELECT 
USING (agent_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()));

CREATE POLICY "Teamleaders can create feedback for their agents" 
ON public.feedback 
FOR INSERT 
WITH CHECK (
  teamleader_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid() AND role = 'TEAMLEADER')
  AND agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "Teamleaders can view feedback they created" 
ON public.feedback 
FOR SELECT 
USING (teamleader_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()));

CREATE POLICY "Teamleaders can update feedback they created" 
ON public.feedback 
FOR UPDATE 
USING (teamleader_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()));

CREATE POLICY "HR can view all feedback" 
ON public.feedback 
FOR SELECT 
USING (is_hr());

-- Add trigger for updated_at
CREATE TRIGGER update_feedback_updated_at
BEFORE UPDATE ON public.feedback
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();