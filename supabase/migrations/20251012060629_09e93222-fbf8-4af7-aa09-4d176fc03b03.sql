-- Create table for forecast requirements
CREATE TABLE IF NOT EXISTS public.forecast_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  month DATE NOT NULL, -- First day of the month
  required_monthly_hours NUMERIC NOT NULL DEFAULT 0,
  required_weekly_hours NUMERIC NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, month)
);

-- Enable RLS
ALTER TABLE public.forecast_requirements ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "WMF can manage forecast requirements for their projects"
ON public.forecast_requirements
FOR ALL
USING (is_wmf_for_project(project_id));

CREATE POLICY "HR can manage all forecast requirements"
ON public.forecast_requirements
FOR ALL
USING (is_hr());

CREATE POLICY "Teamleaders can view forecast requirements for their projects"
ON public.forecast_requirements
FOR SELECT
USING (is_teamleader_for_project(project_id));

-- Trigger for updated_at
CREATE TRIGGER update_forecast_requirements_updated_at
  BEFORE UPDATE ON public.forecast_requirements
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();