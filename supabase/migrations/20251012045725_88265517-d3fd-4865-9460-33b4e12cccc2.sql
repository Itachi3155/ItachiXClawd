-- Add WMF role to user_role enum
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'WMF';

-- Create project_wmf table (assigns WMF to projects)
CREATE TABLE IF NOT EXISTS public.project_wmf (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  wmf_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, wmf_id)
);

-- Create shift_plans table (forecast planning)
CREATE TABLE IF NOT EXISTS public.shift_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  required_agents INTEGER NOT NULL CHECK (required_agents > 0),
  skill_requirement TEXT,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create shift_assignments table (assign agents to shifts)
CREATE TABLE IF NOT EXISTS public.shift_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.shift_plans(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'confirmed', 'sick', 'unavailable', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(shift_id, agent_id)
);

-- Create absences table (sick days, vacation, etc.)
CREATE TABLE IF NOT EXISTS public.absences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('sick', 'vacation', 'personal', 'other')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  comment TEXT,
  marked_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

-- Enable RLS on new tables
ALTER TABLE public.project_wmf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absences ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check WMF role
CREATE OR REPLACE FUNCTION public.is_wmf()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.users 
    WHERE auth_user_id = auth.uid() 
    AND role = 'WMF'
  );
END;
$$;

-- Create security definer function to check if user is WMF for a project
CREATE OR REPLACE FUNCTION public.is_wmf_for_project(project_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM public.project_wmf pw
    JOIN public.users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid() 
    AND pw.project_id = project_uuid
  );
END;
$$;

-- RLS Policies for project_wmf
CREATE POLICY "HR can manage project WMF assignments"
ON public.project_wmf FOR ALL
USING (is_hr());

CREATE POLICY "WMF can view their project assignments"
ON public.project_wmf FOR SELECT
USING (wmf_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

-- RLS Policies for shift_plans
CREATE POLICY "HR can manage all shift plans"
ON public.shift_plans FOR ALL
USING (is_hr());

CREATE POLICY "WMF can manage shift plans for their projects"
ON public.shift_plans FOR ALL
USING (is_wmf_for_project(project_id));

CREATE POLICY "Teamleaders can view shift plans for their projects"
ON public.shift_plans FOR SELECT
USING (is_teamleader_for_project(project_id));

CREATE POLICY "Agents can view shift plans for their projects"
ON public.shift_plans FOR SELECT
USING (is_agent_for_project(project_id));

-- RLS Policies for shift_assignments
CREATE POLICY "HR can manage all shift assignments"
ON public.shift_assignments FOR ALL
USING (is_hr());

CREATE POLICY "WMF can manage shift assignments for their projects"
ON public.shift_assignments FOR ALL
USING (
  shift_id IN (
    SELECT id FROM shift_plans WHERE is_wmf_for_project(project_id)
  )
);

CREATE POLICY "Agents can view their own shift assignments"
ON public.shift_assignments FOR SELECT
USING (
  agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid())
);

-- RLS Policies for absences
CREATE POLICY "HR can manage all absences"
ON public.absences FOR ALL
USING (is_hr());

CREATE POLICY "WMF can manage absences for their project agents"
ON public.absences FOR ALL
USING (
  user_id IN (
    SELECT pa.agent_id 
    FROM project_agents pa
    JOIN project_wmf pw ON pa.project_id = pw.project_id
    JOIN users u ON pw.wmf_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "Teamleaders can manage absences for their agents"
ON public.absences FOR ALL
USING (
  user_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "Users can view their own absences"
ON public.absences FOR SELECT
USING (user_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

-- Create function to get forecast coverage for a shift
CREATE OR REPLACE FUNCTION public.get_shift_coverage(
  p_project_id UUID,
  p_date DATE,
  p_start_time TIME,
  p_end_time TIME
)
RETURNS TABLE(
  required_agents INTEGER,
  active_agents BIGINT,
  coverage_percent NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH shift_requirement AS (
    SELECT COALESCE(SUM(sp.required_agents), 0) as total_required
    FROM shift_plans sp
    WHERE sp.project_id = p_project_id
    AND sp.date = p_date
    AND sp.start_time <= p_end_time
    AND sp.end_time >= p_start_time
  ),
  active_count AS (
    SELECT COUNT(DISTINCT ws.agent_id) as total_active
    FROM work_sessions ws
    WHERE ws.project_id = p_project_id
    AND ws.date = p_date
    AND ws.start_time IS NOT NULL
    AND (ws.end_time IS NULL OR ws.end_time >= (p_date + p_start_time))
    AND ws.start_time <= (p_date + p_end_time)
    AND ws.status NOT IN ('paused_large', 'logged_out')
  )
  SELECT 
    sr.total_required::INTEGER,
    ac.total_active,
    CASE 
      WHEN sr.total_required > 0 THEN ROUND((ac.total_active::NUMERIC / sr.total_required::NUMERIC) * 100, 2)
      ELSE 0
    END as coverage_percent
  FROM shift_requirement sr, active_count ac;
END;
$$;

-- Create trigger for shift_plans updated_at
CREATE OR REPLACE FUNCTION public.update_shift_plans_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_shift_plans_updated_at
BEFORE UPDATE ON public.shift_plans
FOR EACH ROW
EXECUTE FUNCTION public.update_shift_plans_timestamp();

-- Create trigger for shift_assignments updated_at
CREATE TRIGGER update_shift_assignments_updated_at
BEFORE UPDATE ON public.shift_assignments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create trigger for absences updated_at
CREATE TRIGGER update_absences_updated_at
BEFORE UPDATE ON public.absences
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_project_wmf_project ON public.project_wmf(project_id);
CREATE INDEX IF NOT EXISTS idx_project_wmf_wmf ON public.project_wmf(wmf_id);
CREATE INDEX IF NOT EXISTS idx_shift_plans_project_date ON public.shift_plans(project_id, date);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_shift ON public.shift_assignments(shift_id);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_agent ON public.shift_assignments(agent_id);
CREATE INDEX IF NOT EXISTS idx_absences_user_dates ON public.absences(user_id, start_date, end_date);