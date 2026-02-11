-- Add unique constraint on agent_id in working_hours table
ALTER TABLE public.working_hours 
ADD CONSTRAINT working_hours_agent_id_unique UNIQUE (agent_id);