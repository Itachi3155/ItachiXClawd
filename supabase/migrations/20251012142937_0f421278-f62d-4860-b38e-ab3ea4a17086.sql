-- ============================================
-- Phase 1: Tabellen erstellen
-- ============================================

-- 1.1 shift_templates Tabelle
CREATE TABLE IF NOT EXISTS shift_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  template_data JSONB NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE shift_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "WMF can manage templates for their projects"
ON shift_templates FOR ALL
USING (is_wmf_for_project(project_id));

CREATE POLICY "HR can view all templates"
ON shift_templates FOR SELECT
USING (is_hr());

-- 1.2 peak_time_definitions Tabelle
CREATE TABLE peak_time_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  time_start TIME NOT NULL,
  time_end TIME NOT NULL,
  required_agents INTEGER NOT NULL,
  applies_to_days INTEGER[] NOT NULL,
  active BOOLEAN DEFAULT true,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE peak_time_definitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "WMF can manage peak times for their projects"
ON peak_time_definitions FOR ALL
USING (is_wmf_for_project(project_id));

CREATE POLICY "HR can manage all peak times"
ON peak_time_definitions FOR ALL
USING (is_hr());

CREATE POLICY "Teamleaders can view peak times for their projects"
ON peak_time_definitions FOR SELECT
USING (is_teamleader_for_project(project_id));

-- 1.3 daily_shift_adjustments Tabelle
CREATE TABLE daily_shift_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  time_start TIME NOT NULL,
  time_end TIME NOT NULL,
  adjusted_required_agents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  adjusted_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, date, time_start, time_end)
);

ALTER TABLE daily_shift_adjustments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "WMF can manage adjustments for their projects"
ON daily_shift_adjustments FOR ALL
USING (is_wmf_for_project(project_id));

CREATE POLICY "HR can view all adjustments"
ON daily_shift_adjustments FOR SELECT
USING (is_hr());

-- 1.4 shift_plans erweitern
ALTER TABLE shift_plans 
ADD COLUMN IF NOT EXISTS peak_time_id UUID REFERENCES peak_time_definitions(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS adjustment_id UUID REFERENCES daily_shift_adjustments(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS is_auto_generated BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS notes TEXT;

-- ============================================
-- Phase 2: Database Functions
-- ============================================

-- 2.1 Schichten basierend auf Peakzeiten generieren
CREATE OR REPLACE FUNCTION generate_shifts_from_peak_times(
  p_project_id UUID,
  p_date DATE
) RETURNS TABLE(
  time_start TIME,
  time_end TIME,
  required_agents INTEGER,
  peak_time_id UUID
) 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ptd.time_start,
    ptd.time_end,
    CASE 
      WHEN dsa.id IS NOT NULL THEN dsa.adjusted_required_agents
      ELSE ptd.required_agents
    END as required_agents,
    ptd.id as peak_time_id
  FROM peak_time_definitions ptd
  LEFT JOIN daily_shift_adjustments dsa 
    ON dsa.project_id = ptd.project_id 
    AND dsa.date = p_date
    AND dsa.time_start = ptd.time_start
    AND dsa.time_end = ptd.time_end
  WHERE ptd.project_id = p_project_id
    AND ptd.active = true
    AND EXTRACT(ISODOW FROM p_date)::INTEGER = ANY(ptd.applies_to_days)
  ORDER BY ptd.time_start;
END;
$$;

-- 2.2 Automatische Schicht-Erstellung
CREATE OR REPLACE FUNCTION auto_create_daily_shifts(
  p_project_id UUID,
  p_date DATE
) RETURNS INTEGER 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  shift_count INTEGER := 0;
  peak_record RECORD;
  current_user_id UUID;
BEGIN
  -- Get current user ID
  current_user_id := public.get_current_user_id();
  
  -- Lösche bestehende auto-generierte Schichten für diesen Tag
  DELETE FROM shift_plans 
  WHERE project_id = p_project_id 
    AND date = p_date 
    AND is_auto_generated = true;

  -- Erstelle neue Schichten basierend auf Peakzeiten
  FOR peak_record IN 
    SELECT * FROM generate_shifts_from_peak_times(p_project_id, p_date)
  LOOP
    INSERT INTO shift_plans (
      project_id,
      date,
      start_time,
      end_time,
      required_agents,
      peak_time_id,
      is_auto_generated,
      created_by
    ) VALUES (
      p_project_id,
      p_date,
      peak_record.time_start,
      peak_record.time_end,
      peak_record.required_agents,
      peak_record.peak_time_id,
      true,
      current_user_id
    );
    shift_count := shift_count + 1;
  END LOOP;

  RETURN shift_count;
END;
$$;