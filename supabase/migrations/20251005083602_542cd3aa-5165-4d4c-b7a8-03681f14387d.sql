-- Create table for project-specific feedback categories
CREATE TABLE IF NOT EXISTS public.feedback_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL,
  name TEXT NOT NULL,
  example TEXT,
  weight NUMERIC NOT NULL DEFAULT 10,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.feedback_categories ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Teamleaders can manage categories for their projects"
ON public.feedback_categories
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM project_teamleaders pt
    JOIN users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
    AND pt.project_id = feedback_categories.project_id
  )
);

CREATE POLICY "HR can view all feedback categories"
ON public.feedback_categories
FOR SELECT
USING (is_hr());

-- Add index for better performance
CREATE INDEX idx_feedback_categories_project ON public.feedback_categories(project_id);

-- Add trigger for updated_at
CREATE TRIGGER update_feedback_categories_updated_at
BEFORE UPDATE ON public.feedback_categories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();