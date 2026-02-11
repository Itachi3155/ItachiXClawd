-- Create projects table
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on projects
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Add project_id to teams table
ALTER TABLE public.teams ADD COLUMN project_id UUID REFERENCES public.projects(id);

-- Update teams table to make project_id required for new records
-- (we'll set a default project for existing data)

-- Insert the default "Freenet und Klarmobil Sale" project
INSERT INTO public.projects (name, description) 
VALUES ('Freenet und Klarmobil Sale', 'Sales project for Freenet and Klarmobil products');

-- Update existing teams to belong to the default project
UPDATE public.teams 
SET project_id = (SELECT id FROM public.projects WHERE name = 'Freenet und Klarmobil Sale' LIMIT 1)
WHERE project_id IS NULL;

-- Make project_id required for teams going forward
ALTER TABLE public.teams ALTER COLUMN project_id SET NOT NULL;

-- Create RLS policies for projects
CREATE POLICY "HR can manage all projects" 
ON public.projects 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Teamleaders can view their projects" 
ON public.projects 
FOR SELECT 
USING (id IN (
  SELECT t.project_id 
  FROM teams t 
  WHERE t.teamleader_id = (
    SELECT profiles.id 
    FROM profiles 
    WHERE profiles.user_id = auth.uid()
  )
));

-- Update existing RLS policies for teams to work with projects
DROP POLICY IF EXISTS "Teamleaders can view their teams" ON public.teams;
CREATE POLICY "Teamleaders can view their teams" 
ON public.teams 
FOR SELECT 
USING (teamleader_id = (
  SELECT profiles.id 
  FROM profiles 
  WHERE profiles.user_id = auth.uid()
));

-- Add trigger for projects timestamp updates
CREATE TRIGGER update_projects_updated_at
BEFORE UPDATE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();