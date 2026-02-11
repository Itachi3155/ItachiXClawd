-- Fix foreign key relationships and RLS policies

-- First, add proper foreign keys
ALTER TABLE agents ADD CONSTRAINT agents_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE agents ADD CONSTRAINT agents_team_id_fkey 
FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

ALTER TABLE teams ADD CONSTRAINT teams_teamleader_id_fkey 
FOREIGN KEY (teamleader_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE teams ADD CONSTRAINT teams_project_id_fkey 
FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;

ALTER TABLE working_hours ADD CONSTRAINT working_hours_agent_id_fkey 
FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE;

ALTER TABLE working_hours ADD CONSTRAINT working_hours_updated_by_fkey 
FOREIGN KEY (updated_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- Fix RLS policy for working_hours to allow HR updates
DROP POLICY IF EXISTS "HR can view all working hours" ON working_hours;
DROP POLICY IF EXISTS "HR can update all working hours" ON working_hours;

CREATE POLICY "HR can manage all working hours" 
ON working_hours 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role));

-- Fix agents policies to allow proper team assignment
DROP POLICY IF EXISTS "HR can manage all agents" ON agents;

CREATE POLICY "HR can manage all agents" 
ON agents 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));