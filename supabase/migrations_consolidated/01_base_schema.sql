/*
  ============================================================================
  MIGRATION 01: BASE SCHEMA
  ============================================================================
  
  Konsolidiert aus: Migrations 1-30 (August-September 2025)
  
  Enthält:
  - Enums (user_role, app_role, vacation_status, shift_swap_status)
  - Core Tables (users, projects, working_hours)
  - Project Relationships (project_agents, project_teamleaders, project_wmf)
  - Security Definer Functions (Basis-Funktionen)
  
  Security Fixes:
  - Alle Functions mit SET search_path = public
  - RLS auf allen Tables aktiviert
  - Korrekte Foreign Key Constraints
*/

-- ============================================================================
-- ENUMS
-- ============================================================================

-- App roles for authorization
CREATE TYPE public.app_role AS ENUM ('hr', 'teamleader', 'agent');

-- User roles in the system
CREATE TYPE public.user_role AS ENUM ('HR', 'TEAMLEADER', 'AGENT', 'WMF');

-- Vacation request status
CREATE TYPE public.vacation_status AS ENUM ('requested', 'approved', 'rejected');

-- Shift swap request status
CREATE TYPE public.shift_swap_status AS ENUM (
  'pending',
  'approved_by_target',
  'approved_by_wmf',
  'rejected',
  'cancelled'
);

-- ============================================================================
-- CORE TABLES
-- ============================================================================

-- Users table (contains all system users)
CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'AGENT',
  employment_start_date DATE DEFAULT CURRENT_DATE,
  monthly_contract_hours NUMERIC DEFAULT 160,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Projects table
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Project-Teamleader assignments (many-to-many)
CREATE TABLE public.project_teamleaders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  teamleader_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, teamleader_id)
);

-- Project-Agent assignments (many-to-many)
CREATE TABLE public.project_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, agent_id)
);

-- Project-WMF assignments (many-to-many)
CREATE TABLE public.project_wmf (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  wmf_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, wmf_id)
);

-- Working hours and vacation tracking for agents
CREATE TABLE public.working_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  plus_minus_hours NUMERIC NOT NULL DEFAULT 0,
  remaining_vacation_days INTEGER NOT NULL DEFAULT 20,
  base_vacation_days INTEGER DEFAULT 20,
  last_vacation_update DATE DEFAULT CURRENT_DATE,
  updated_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX idx_users_auth_user_id ON public.users(auth_user_id);
CREATE INDEX idx_users_role ON public.users(role);
CREATE INDEX idx_project_agents_project_id ON public.project_agents(project_id);
CREATE INDEX idx_project_agents_agent_id ON public.project_agents(agent_id);
CREATE INDEX idx_project_teamleaders_project_id ON public.project_teamleaders(project_id);
CREATE INDEX idx_project_teamleaders_teamleader_id ON public.project_teamleaders(teamleader_id);
CREATE INDEX idx_project_wmf_project_id ON public.project_wmf(project_id);
CREATE INDEX idx_project_wmf_wmf_id ON public.project_wmf(wmf_id);
CREATE INDEX idx_working_hours_agent_id ON public.working_hours(agent_id);

-- ============================================================================
-- SECURITY DEFINER FUNCTIONS
-- ============================================================================

-- Get current user's app-specific ID
CREATE OR REPLACE FUNCTION public.get_current_user_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (SELECT id FROM public.users WHERE auth_user_id = auth.uid());
END;
$$;

-- Get current user's role
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS user_role
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE auth_user_id = auth.uid();
$$;

-- Check if current user is HR
CREATE OR REPLACE FUNCTION public.is_hr()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.users 
    WHERE auth_user_id = auth.uid() 
    AND role = 'HR'
  );
END;
$$;

-- Check if current user is WMF
CREATE OR REPLACE FUNCTION public.is_wmf()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.users 
    WHERE auth_user_id = auth.uid() 
    AND role = 'WMF'
  );
END;
$$;

-- Check if current user is teamleader for specific project
CREATE OR REPLACE FUNCTION public.is_teamleader_for_project(project_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM public.project_teamleaders pt
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid() 
    AND pt.project_id = project_uuid
  );
END;
$$;

-- Check if current user is WMF for specific project
CREATE OR REPLACE FUNCTION public.is_wmf_for_project(project_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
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

-- Check if current user is agent for specific project
CREATE OR REPLACE FUNCTION public.is_agent_for_project(project_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM public.project_agents pa
    JOIN public.users u ON pa.agent_id = u.id
    WHERE u.auth_user_id = auth.uid() 
    AND pa.project_id = project_uuid
  );
END;
$$;

-- Check if agent is in teamleader's projects
CREATE OR REPLACE FUNCTION public.is_agent_in_teamleader_projects(agent_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users tl ON pt.teamleader_id = tl.id
    WHERE pa.agent_id = agent_user_id
    AND tl.auth_user_id = auth.uid()
  );
END;
$$;

-- Check if agent is in WMF's projects
CREATE OR REPLACE FUNCTION public.is_agent_in_wmf_projects(agent_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.project_agents pa
    JOIN public.project_wmf pw ON pa.project_id = pw.project_id
    JOIN public.users wmf_user ON pw.wmf_id = wmf_user.id
    WHERE pa.agent_id = agent_user_id
    AND wmf_user.auth_user_id = auth.uid()
  );
$$;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Universal timestamp update trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Apply timestamp triggers
CREATE TRIGGER update_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_working_hours_updated_at
  BEFORE UPDATE ON public.working_hours
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Set created_by on projects
CREATE OR REPLACE FUNCTION public.set_project_created_by()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.created_by := public.get_current_user_id();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_project_created_by
  BEFORE INSERT ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.set_project_created_by();

-- Auto-create working_hours when new agent user created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (auth_user_id, name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'name', NEW.email),
    NEW.email,
    COALESCE((NEW.raw_user_meta_data ->> 'role')::user_role, 'AGENT')
  );
  
  -- If user is an agent, create working hours record
  IF COALESCE((NEW.raw_user_meta_data ->> 'role')::user_role, 'AGENT') = 'AGENT' THEN
    INSERT INTO public.working_hours (agent_id)
    VALUES ((SELECT id FROM public.users WHERE auth_user_id = NEW.id));
  END IF;
  
  RETURN NEW;
END;
$$;

-- User deletion trigger
CREATE OR REPLACE FUNCTION public.handle_user_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM auth.users WHERE id = OLD.auth_user_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER on_user_deleted
  AFTER DELETE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_user_deletion();

-- ============================================================================
-- ENABLE ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_teamleaders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_wmf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.working_hours ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.users IS 'Core users table with role-based access';
COMMENT ON TABLE public.projects IS 'Projects managed in the system';
COMMENT ON TABLE public.working_hours IS 'Tracks plus/minus hours and vacation days for agents';
COMMENT ON FUNCTION public.is_hr() IS 'Security definer function to check if current user is HR';
COMMENT ON FUNCTION public.is_wmf() IS 'Security definer function to check if current user is WMF';
COMMENT ON FUNCTION public.is_teamleader_for_project(UUID) IS 'Security definer function to check if current user is teamleader for a project';
COMMENT ON FUNCTION public.is_wmf_for_project(UUID) IS 'Security definer function to check if current user is WMF for a project';