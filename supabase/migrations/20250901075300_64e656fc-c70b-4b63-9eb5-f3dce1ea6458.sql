-- Fix RLS policies for working_hours and agents without duplicate constraints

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