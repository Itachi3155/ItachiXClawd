-- Complete database restructure for scalable project-based architecture

-- Drop existing tables to rebuild with clean structure
DROP TABLE IF EXISTS public.sales CASCADE;
DROP TABLE IF EXISTS public.schedules CASCADE;
DROP TABLE IF EXISTS public.vacations CASCADE;
DROP TABLE IF EXISTS public.working_hours CASCADE;
DROP TABLE IF EXISTS public.agents CASCADE;
DROP TABLE IF EXISTS public.teams CASCADE;
DROP TABLE IF EXISTS public.projects CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- Create enum for user roles
DROP TYPE IF EXISTS public.user_role CASCADE;
CREATE TYPE public.user_role AS ENUM ('HR', 'TEAMLEADER', 'AGENT');

-- Create enum for vacation status
DROP TYPE IF EXISTS public.vacation_status CASCADE;
CREATE TYPE public.vacation_status AS ENUM ('requested', 'approved', 'rejected');

-- 1. Users table (simplified from profiles)
CREATE TABLE public.users (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role user_role NOT NULL DEFAULT 'AGENT',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 2. Projects table
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 3. Project-Teamleader junction table
CREATE TABLE public.project_teamleaders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  teamleader_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, teamleader_id)
);

-- 4. Project-Agent junction table
CREATE TABLE public.project_agents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, agent_id)
);

-- 5. Vacations table
CREATE TABLE public.vacations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.users(id),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status vacation_status NOT NULL DEFAULT 'requested',
  reason TEXT,
  hr_feedback TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 6. Working hours table
CREATE TABLE public.working_hours (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.users(id),
  plus_minus_hours NUMERIC NOT NULL DEFAULT 0,
  remaining_vacation_days INTEGER NOT NULL DEFAULT 20,
  updated_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 7. Sales table
CREATE TABLE public.sales (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id),
  agent_id UUID NOT NULL REFERENCES public.users(id),
  category TEXT NOT NULL,
  anrufe INTEGER NOT NULL DEFAULT 0,
  sales INTEGER NOT NULL DEFAULT 0,
  stornos INTEGER NOT NULL DEFAULT 0,
  conversion_rate NUMERIC GENERATED ALWAYS AS (
    CASE WHEN anrufe > 0 THEN (sales::NUMERIC / anrufe * 100) ELSE 0 END
  ) STORED,
  netto_conversion_rate NUMERIC GENERATED ALWAYS AS (
    CASE WHEN anrufe > 0 THEN ((sales - stornos)::NUMERIC / anrufe * 100) ELSE 0 END
  ) STORED,
  bonus_amount NUMERIC GENERATED ALWAYS AS (
    CASE 
      WHEN anrufe > 0 AND ((sales - stornos)::NUMERIC / anrufe * 100) > 35 THEN (sales - stornos) * 2.50
      WHEN anrufe > 0 AND ((sales - stornos)::NUMERIC / anrufe * 100) >= 30 THEN (sales - stornos) * 1.25
      WHEN anrufe > 0 AND ((sales - stornos)::NUMERIC / anrufe * 100) < 30 THEN (sales - stornos) * 0.50
      ELSE 0
    END
  ) STORED,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 8. Schedules table
CREATE TABLE public.schedules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id),
  agent_id UUID REFERENCES public.users(id), -- Optional for individual schedules
  file_url TEXT,
  schedule_data JSONB, -- For flexible schedule storage
  uploaded_by UUID NOT NULL REFERENCES public.users(id),
  uploaded_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_teamleaders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;

-- Create security definer functions
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS user_role
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE auth_user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.users WHERE auth_user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_hr()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users 
    WHERE auth_user_id = auth.uid() AND role = 'HR'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_teamleader_for_project(project_uuid UUID)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_teamleaders pt
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid() AND pt.project_id = project_uuid
  );
$$;

CREATE OR REPLACE FUNCTION public.is_agent_for_project(project_uuid UUID)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_agents pa
    JOIN public.users u ON pa.agent_id = u.id
    WHERE u.auth_user_id = auth.uid() AND pa.project_id = project_uuid
  );
$$;

-- RLS Policies for users table
CREATE POLICY "Users can view their own profile" ON public.users
FOR SELECT USING (auth_user_id = auth.uid());

CREATE POLICY "HR can view all users" ON public.users
FOR SELECT USING (public.is_hr());

CREATE POLICY "HR can update all users" ON public.users
FOR UPDATE USING (public.is_hr());

CREATE POLICY "HR can insert users" ON public.users
FOR INSERT WITH CHECK (public.is_hr());

CREATE POLICY "Users can update their own profile" ON public.users
FOR UPDATE USING (auth_user_id = auth.uid());

-- RLS Policies for projects table
CREATE POLICY "HR can manage all projects" ON public.projects
FOR ALL USING (public.is_hr());

CREATE POLICY "Teamleaders can view their projects" ON public.projects
FOR SELECT USING (
  id IN (
    SELECT pt.project_id FROM public.project_teamleaders pt
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "Agents can view their projects" ON public.projects
FOR SELECT USING (
  id IN (
    SELECT pa.project_id FROM public.project_agents pa
    JOIN public.users u ON pa.agent_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

-- RLS Policies for project_teamleaders table
CREATE POLICY "HR can manage project teamleaders" ON public.project_teamleaders
FOR ALL USING (public.is_hr());

CREATE POLICY "Teamleaders can view their assignments" ON public.project_teamleaders
FOR SELECT USING (
  teamleader_id IN (
    SELECT id FROM public.users WHERE auth_user_id = auth.uid()
  )
);

-- RLS Policies for project_agents table
CREATE POLICY "HR can manage project agents" ON public.project_agents
FOR ALL USING (public.is_hr());

CREATE POLICY "Teamleaders can manage their project agents" ON public.project_agents
FOR ALL USING (public.is_teamleader_for_project(project_id));

CREATE POLICY "Agents can view their assignments" ON public.project_agents
FOR SELECT USING (
  agent_id IN (
    SELECT id FROM public.users WHERE auth_user_id = auth.uid()
  )
);

-- RLS Policies for vacations table
CREATE POLICY "HR can manage all vacations" ON public.vacations
FOR ALL USING (public.is_hr());

CREATE POLICY "Agents can manage their own vacations" ON public.vacations
FOR ALL USING (
  agent_id IN (
    SELECT id FROM public.users WHERE auth_user_id = auth.uid()
  )
);

CREATE POLICY "Teamleaders can view their agents' vacations" ON public.vacations
FOR SELECT USING (
  agent_id IN (
    SELECT pa.agent_id FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

-- RLS Policies for working_hours table
CREATE POLICY "HR can manage all working hours" ON public.working_hours
FOR ALL USING (public.is_hr());

CREATE POLICY "Agents can view their own working hours" ON public.working_hours
FOR SELECT USING (
  agent_id IN (
    SELECT id FROM public.users WHERE auth_user_id = auth.uid()
  )
);

CREATE POLICY "Teamleaders can manage their agents' working hours" ON public.working_hours
FOR ALL USING (
  agent_id IN (
    SELECT pa.agent_id FROM public.project_agents pa
    JOIN public.project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
  )
);

-- RLS Policies for sales table
CREATE POLICY "HR can view all sales" ON public.sales
FOR SELECT USING (public.is_hr());

CREATE POLICY "Teamleaders can manage their project sales" ON public.sales
FOR ALL USING (public.is_teamleader_for_project(project_id));

CREATE POLICY "Agents can view their own sales" ON public.sales
FOR SELECT USING (
  agent_id IN (
    SELECT id FROM public.users WHERE auth_user_id = auth.uid()
  )
);

-- RLS Policies for schedules table
CREATE POLICY "HR can view all schedules" ON public.schedules
FOR SELECT USING (public.is_hr());

CREATE POLICY "Teamleaders can manage their project schedules" ON public.schedules
FOR ALL USING (public.is_teamleader_for_project(project_id));

CREATE POLICY "Agents can view their own schedules" ON public.schedules
FOR SELECT USING (
  agent_id IN (
    SELECT id FROM public.users WHERE auth_user_id = auth.uid()
  ) OR agent_id IS NULL AND public.is_agent_for_project(project_id)
);

-- Create triggers for updated_at timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_vacations_updated_at BEFORE UPDATE ON public.vacations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_working_hours_updated_at BEFORE UPDATE ON public.working_hours
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sales_updated_at BEFORE UPDATE ON public.sales
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_schedules_updated_at BEFORE UPDATE ON public.schedules
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to handle new user registration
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

-- Create trigger for new user creation
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create function to update vacation balance when vacation is approved
CREATE OR REPLACE FUNCTION public.update_vacation_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only process if status changed to approved
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    DECLARE
      days_used INTEGER;
    BEGIN
      days_used := NEW.end_date - NEW.start_date + 1;
      
      -- Update remaining vacation days
      UPDATE public.working_hours 
      SET remaining_vacation_days = remaining_vacation_days - days_used,
          updated_at = now()
      WHERE agent_id = NEW.agent_id;
    END;
  END IF;
  
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_vacation_balance_trigger
AFTER UPDATE ON public.vacations
FOR EACH ROW EXECUTE FUNCTION public.update_vacation_balance();