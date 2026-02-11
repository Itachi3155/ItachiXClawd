-- Add bonus_column_names to project_salary_config
ALTER TABLE public.project_salary_config 
ADD COLUMN bonus_column_names JSONB NOT NULL DEFAULT '[]'::jsonb;