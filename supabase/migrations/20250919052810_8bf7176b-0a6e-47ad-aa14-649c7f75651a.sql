-- Clean up and recreate sick days functionality properly
DROP TABLE IF EXISTS public.sick_days CASCADE;

CREATE TABLE public.sick_days (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL,
  date DATE NOT NULL,
  marked_by UUID NOT NULL,
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, date)
);

-- Enable RLS for sick_days
ALTER TABLE public.sick_days ENABLE ROW LEVEL SECURITY;

-- RLS policies for sick_days
CREATE POLICY "HR can manage all sick days" 
ON public.sick_days 
FOR ALL 
USING (is_hr());

CREATE POLICY "Teamleaders can manage sick days for their agents" 
ON public.sick_days 
FOR ALL 
USING (
  agent_id IN (
    SELECT pa.agent_id 
    FROM project_agents pa 
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id 
    JOIN users u ON pt.teamleader_id = u.id 
    WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "Agents can view their own sick days" 
ON public.sick_days 
FOR SELECT 
USING (
  agent_id IN (
    SELECT id FROM users WHERE auth_user_id = auth.uid()
  )
);