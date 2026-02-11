-- Add is_default column to shift_templates table
ALTER TABLE public.shift_templates 
ADD COLUMN is_default boolean DEFAULT false;

-- Create unique constraint to ensure only one default template per project
CREATE UNIQUE INDEX idx_shift_templates_default_per_project 
ON public.shift_templates (project_id) 
WHERE is_default = true;

-- Add comment for documentation
COMMENT ON COLUMN public.shift_templates.is_default IS 'Indicates if this is the default template for the project. Only one default template per project allowed.';
