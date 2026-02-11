/*
  ============================================================================
  MIGRATION 03: SHIFT PLANNING SYSTEM
  ============================================================================
  
  Konsolidiert aus: WMF Shift Planning Migrations
  
  Enthält:
  - shift_plans (WMF Schichtpläne)
  - shift_assignments (Agent-Schicht Zuweisungen)
  - shift_overrides (Tagesübersteuerung für Agenten)
  - shift_templates (Wiederverwendbare Schichtvorlagen)
  - shift_swap_requests (Schichttausch zwischen Agenten)
  - weekly_schedules (Wöchentliche wiederkehrende Schichten)
  - peak_time_definitions (Stoßzeit-Definitionen)
  - daily_shift_adjustments (Tagesanpassungen für Stoßzeiten)
*/

-- ============================================================================
-- TABLES
-- ============================================================================

-- Weekly schedules: Wiederkehrende wöchentliche Schichten
CREATE TABLE public.weekly_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  shift_type TEXT NOT NULL,
  shift_start TIME,
  shift_end TIME,
  break_start TIME NOT NULL,
  break_end TIME NOT NULL,
  day_off INTEGER NOT NULL,
  work_days INTEGER[] DEFAULT '{1,2,3,4,5,6}',
  created_by UUID NOT NULL REFERENCES public.users(id),
  modified_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  modified_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Shift overrides: Tagesübersteuerungen für einzelne Agenten
CREATE TABLE public.shift_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  shift_type TEXT NOT NULL,
  shift_start TIME NOT NULL,
  shift_end TIME NOT NULL,
  break_start TIME,
  break_end TIME,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Peak time definitions: Stoßzeit-Definitionen
CREATE TABLE public.peak_time_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  time_start TIME NOT NULL,
  time_end TIME NOT NULL,
  required_agents INTEGER NOT NULL,
  applies_to_days INTEGER[] NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  notes TEXT,
  created_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Daily shift adjustments: Tagesanpassungen
CREATE TABLE public.daily_shift_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  time_start TIME NOT NULL,
  time_end TIME NOT NULL,
  adjusted_required_agents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  adjusted_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(project_id, date, time_start, time_end)
);

-- Shift plans: WMF Schichtpläne
CREATE TABLE public.shift_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  required_agents INTEGER NOT NULL CHECK (required_agents > 0),
  skill_requirement TEXT,
  notes TEXT,
  peak_time_id UUID REFERENCES public.peak_time_definitions(id) ON DELETE SET NULL,
  adjustment_id UUID REFERENCES public.daily_shift_adjustments(id) ON DELETE SET NULL,
  is_auto_generated BOOLEAN DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Shift assignments: Agent-Schicht-Zuweisungen
CREATE TABLE public.shift_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.shift_plans(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (
    status IN ('planned', 'confirmed', 'sick', 'unavailable', 'cancelled')
  ),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(shift_id, agent_id)
);

-- Shift templates: Wiederverwendbare Schichtvorlagen
CREATE TABLE public.shift_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  template_data JSONB NOT NULL,
  is_default BOOLEAN DEFAULT FALSE,
  created_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Shift swap requests: Schichttausch-Anfragen
CREATE TABLE public.shift_swap_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requester_shift_id UUID NOT NULL REFERENCES public.shift_assignments(id) ON DELETE CASCADE,
  target_shift_id UUID NOT NULL REFERENCES public.shift_assignments(id) ON DELETE CASCADE,
  status shift_swap_status NOT NULL DEFAULT 'pending',
  requester_message TEXT,
  target_response TEXT,
  wmf_response TEXT,
  approved_by_wmf_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT different_agents CHECK (requester_agent_id != target_agent_id),
  CONSTRAINT different_shifts CHECK (requester_shift_id != target_shift_id)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

CREATE INDEX idx_weekly_schedules_agent ON public.weekly_schedules(agent_id);
CREATE INDEX idx_weekly_schedules_week_start ON public.weekly_schedules(week_start);
CREATE INDEX idx_shift_overrides_agent_date ON public.shift_overrides(agent_id, date);
CREATE INDEX idx_shift_plans_project_date ON public.shift_plans(project_id, date);
CREATE INDEX idx_shift_assignments_shift ON public.shift_assignments(shift_id);
CREATE INDEX idx_shift_assignments_agent ON public.shift_assignments(agent_id);
CREATE INDEX idx_shift_swap_requests_requester ON public.shift_swap_requests(requester_agent_id);
CREATE INDEX idx_shift_swap_requests_target ON public.shift_swap_requests(target_agent_id);
CREATE INDEX idx_shift_swap_requests_status ON public.shift_swap_requests(status);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Get shift times by shift type
CREATE OR REPLACE FUNCTION public.get_shift_times(shift_type TEXT)
RETURNS TABLE(start_time TIME, end_time TIME)
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT 
    CASE 
      WHEN shift_type = 'frueh' THEN '08:00'::TIME
      WHEN shift_type = 'mittel' THEN '09:30'::TIME
      WHEN shift_type = 'spaet' THEN '11:30'::TIME
    END as start_time,
    CASE 
      WHEN shift_type = 'frueh' THEN '16:30'::TIME
      WHEN shift_type = 'mittel' THEN '18:00'::TIME
      WHEN shift_type = 'spaet' THEN '20:00'::TIME
    END as end_time;
$$;

-- Generate shifts from peak times
CREATE OR REPLACE FUNCTION public.generate_shifts_from_peak_times(
  p_project_id UUID,
  p_date DATE
)
RETURNS TABLE(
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
    AND ptd.active = TRUE
    AND EXTRACT(ISODOW FROM p_date)::INTEGER = ANY(ptd.applies_to_days)
  ORDER BY ptd.time_start;
END;
$$;

-- Auto-create daily shifts from peak times
CREATE OR REPLACE FUNCTION public.auto_create_daily_shifts(
  p_project_id UUID,
  p_date DATE
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  shift_count INTEGER := 0;
  peak_record RECORD;
  current_user_id UUID;
BEGIN
  SET LOCAL row_security = off;
  current_user_id := public.get_current_user_id();
  
  DELETE FROM shift_plans 
  WHERE project_id = p_project_id 
    AND date = p_date 
    AND is_auto_generated = TRUE;

  FOR peak_record IN 
    SELECT * FROM generate_shifts_from_peak_times(p_project_id, p_date)
  LOOP
    INSERT INTO shift_plans (
      project_id, date, start_time, end_time,
      required_agents, peak_time_id,
      is_auto_generated, created_by
    ) VALUES (
      p_project_id, p_date,
      peak_record.time_start, peak_record.time_end,
      peak_record.required_agents, peak_record.peak_time_id,
      TRUE, current_user_id
    );
    shift_count := shift_count + 1;
  END LOOP;

  RETURN shift_count;
END;
$$;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_weekly_schedules_modified_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.modified_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_weekly_schedules_modified_at
  BEFORE UPDATE ON public.weekly_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.update_weekly_schedules_modified_at();

CREATE OR REPLACE FUNCTION public.update_shift_plans_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_shift_plans_timestamp
  BEFORE UPDATE ON public.shift_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.update_shift_plans_timestamp();

-- ============================================================================
-- ENABLE ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE public.weekly_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peak_time_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_shift_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_swap_requests ENABLE ROW LEVEL SECURITY;