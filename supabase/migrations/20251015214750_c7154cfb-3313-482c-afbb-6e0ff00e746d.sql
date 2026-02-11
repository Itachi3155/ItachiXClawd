-- Add explicit SELECT policy for teamleaders to view their project agents
CREATE POLICY "Teamleaders can view their project agents" 
ON public.project_agents 
FOR SELECT 
USING (is_teamleader_for_project(project_id));