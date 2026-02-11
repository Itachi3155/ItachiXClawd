-- Tabelle für projektspezifische Gehaltskonfiguration
CREATE TABLE public.project_salary_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  bonus_columns INTEGER NOT NULL DEFAULT 2,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID NOT NULL,
  UNIQUE(project_id)
);

-- RLS aktivieren
ALTER TABLE public.project_salary_config ENABLE ROW LEVEL SECURITY;

-- HR kann alles verwalten
CREATE POLICY "HR can manage all salary configs" 
ON public.project_salary_config 
FOR ALL 
USING (is_hr());

-- Teamleiter können Konfiguration für ihre Projekte verwalten
CREATE POLICY "Teamleaders can manage config for their projects" 
ON public.project_salary_config 
FOR ALL 
USING (is_teamleader_for_project(project_id));

-- WMF können Konfigurationen für ihre Projekte einsehen
CREATE POLICY "WMF can view configs for their projects" 
ON public.project_salary_config 
FOR SELECT 
USING (is_wmf_for_project(project_id));

-- Trigger für updated_at
CREATE TRIGGER update_project_salary_config_updated_at
BEFORE UPDATE ON public.project_salary_config
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();