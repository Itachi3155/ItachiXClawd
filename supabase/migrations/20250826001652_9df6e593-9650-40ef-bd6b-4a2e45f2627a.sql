-- Create app roles enum
CREATE TYPE public.app_role AS ENUM ('hr', 'teamleader', 'agent');

-- Create profiles table for user data
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role app_role NOT NULL DEFAULT 'agent',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create teams table
CREATE TABLE public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  teamleader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create agents table (linking agents to teams)
CREATE TABLE public.agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create sales table
CREATE TABLE public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  project TEXT NOT NULL CHECK (project IN ('freenet', 'klarmobil')),
  calls INTEGER NOT NULL DEFAULT 0,
  sales INTEGER NOT NULL DEFAULT 0,
  stornos INTEGER NOT NULL DEFAULT 0,
  order_numbers TEXT[],
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create schedules table
CREATE TABLE public.schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  shift_start TIME,
  shift_end TIME,
  project TEXT CHECK (project IN ('freenet', 'klarmobil')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, day)
);

-- Create vacations table
CREATE TABLE public.vacations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create working_hours table
CREATE TABLE public.working_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL UNIQUE REFERENCES public.agents(id) ON DELETE CASCADE,
  plus_hours INTEGER NOT NULL DEFAULT 0,
  remaining_vacation_days INTEGER NOT NULL DEFAULT 20,
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.working_hours ENABLE ROW LEVEL SECURITY;

-- Create function to get user role
CREATE OR REPLACE FUNCTION public.get_user_role(user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE profiles.user_id = $1;
$$;

-- Create function to check if user has role
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE user_id = _user_id AND role = _role
  );
$$;

-- RLS Policies for profiles
CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "HR can view all profiles"
ON public.profiles FOR SELECT
USING (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "HR can insert profiles"
ON public.profiles FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "HR can update all profiles"
ON public.profiles FOR UPDATE
USING (public.has_role(auth.uid(), 'hr'));

-- RLS Policies for teams
CREATE POLICY "HR can manage all teams"
ON public.teams FOR ALL
USING (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "Teamleaders can view their teams"
ON public.teams FOR SELECT
USING (teamleader_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid()));

-- RLS Policies for agents
CREATE POLICY "HR can manage all agents"
ON public.agents FOR ALL
USING (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "Teamleaders can manage their agents"
ON public.agents FOR ALL
USING (
  team_id IN (
    SELECT id FROM public.teams 
    WHERE teamleader_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

CREATE POLICY "Agents can view their own data"
ON public.agents FOR SELECT
USING (user_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid()));

-- RLS Policies for sales
CREATE POLICY "HR can view all sales"
ON public.sales FOR SELECT
USING (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "Teamleaders can manage their agents' sales"
ON public.sales FOR ALL
USING (
  agent_id IN (
    SELECT a.id FROM public.agents a
    JOIN public.teams t ON a.team_id = t.id
    WHERE t.teamleader_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

CREATE POLICY "Agents can view their own sales"
ON public.sales FOR SELECT
USING (
  agent_id = (
    SELECT id FROM public.agents 
    WHERE user_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

-- RLS Policies for schedules
CREATE POLICY "HR can view all schedules"
ON public.schedules FOR SELECT
USING (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "Teamleaders can manage their agents' schedules"
ON public.schedules FOR ALL
USING (
  agent_id IN (
    SELECT a.id FROM public.agents a
    JOIN public.teams t ON a.team_id = t.id
    WHERE t.teamleader_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

CREATE POLICY "Agents can view their own schedules"
ON public.schedules FOR SELECT
USING (
  agent_id = (
    SELECT id FROM public.agents 
    WHERE user_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

-- RLS Policies for vacations
CREATE POLICY "HR can manage all vacations"
ON public.vacations FOR ALL
USING (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "Teamleaders can view their agents' vacations"
ON public.vacations FOR SELECT
USING (
  agent_id IN (
    SELECT a.id FROM public.agents a
    JOIN public.teams t ON a.team_id = t.id
    WHERE t.teamleader_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

CREATE POLICY "Agents can manage their own vacations"
ON public.vacations FOR ALL
USING (
  agent_id = (
    SELECT id FROM public.agents 
    WHERE user_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

-- RLS Policies for working_hours
CREATE POLICY "HR can view all working hours"
ON public.working_hours FOR SELECT
USING (public.has_role(auth.uid(), 'hr'));

CREATE POLICY "Teamleaders can manage their agents' working hours"
ON public.working_hours FOR ALL
USING (
  agent_id IN (
    SELECT a.id FROM public.agents a
    JOIN public.teams t ON a.team_id = t.id
    WHERE t.teamleader_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

CREATE POLICY "Agents can view their own working hours"
ON public.working_hours FOR SELECT
USING (
  agent_id = (
    SELECT id FROM public.agents 
    WHERE user_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  )
);

-- Create trigger function for updating timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for all tables
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_agents_updated_at
  BEFORE UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sales_updated_at
  BEFORE UPDATE ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_schedules_updated_at
  BEFORE UPDATE ON public.schedules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_vacations_updated_at
  BEFORE UPDATE ON public.vacations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_working_hours_updated_at
  BEFORE UPDATE ON public.working_hours
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to handle new user registration
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'name', NEW.email),
    COALESCE((NEW.raw_user_meta_data ->> 'role')::app_role, 'agent')
  );
  
  -- If user is an agent, create agent record and working hours
  IF COALESCE((NEW.raw_user_meta_data ->> 'role')::app_role, 'agent') = 'agent' THEN
    INSERT INTO public.agents (user_id) 
    VALUES ((SELECT id FROM public.profiles WHERE user_id = NEW.id));
    
    INSERT INTO public.working_hours (agent_id)
    VALUES ((SELECT id FROM public.agents WHERE user_id = (SELECT id FROM public.profiles WHERE user_id = NEW.id)));
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger for new user registration
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();