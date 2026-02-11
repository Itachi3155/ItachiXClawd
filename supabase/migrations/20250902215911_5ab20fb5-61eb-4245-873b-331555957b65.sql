-- First drop the dependent RLS policies on schedules table
DROP POLICY IF EXISTS "Agents can view their own schedules" ON public.schedules;
DROP POLICY IF EXISTS "HR can view all schedules" ON public.schedules;
DROP POLICY IF EXISTS "Teamleaders can manage their agents' schedules" ON public.schedules;

-- Drop existing foreign key constraints and tables that need restructuring
DROP TABLE IF EXISTS sales CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP TABLE IF EXISTS working_hours CASCADE;

-- Rename profiles to users for consistency
ALTER TABLE profiles RENAME TO users;

-- Update projects table structure
ALTER TABLE projects 
ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;

-- Create project_teamleaders table first
CREATE TABLE public.project_teamleaders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  teamleader_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, teamleader_id)
);

-- Create project_agents table
CREATE TABLE public.project_agents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, agent_id)
);

-- Update schedules table - drop columns with CASCADE and modify
ALTER TABLE schedules 
DROP COLUMN IF EXISTS shift_start CASCADE,
DROP COLUMN IF EXISTS shift_end CASCADE,
DROP COLUMN IF EXISTS day CASCADE,
DROP COLUMN IF EXISTS agent_id CASCADE,
ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS file_url TEXT,
ADD COLUMN IF NOT EXISTS file_name TEXT;

-- Create sales_configs table
CREATE TABLE public.sales_configs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  category_name TEXT NOT NULL,
  fields JSONB NOT NULL DEFAULT '["Anrufe", "Sales", "Stornos", "Conversion Rate", "Netto Conversion Rate"]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, category_name)
);

-- Create sales_data table
CREATE TABLE public.sales_data (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  category_name TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  bonus_amount DECIMAL(10,2) DEFAULT 0,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create vacation_days table
CREATE TABLE public.vacation_days (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('frei', 'beantragt', 'genehmigt', 'blockiert')),
  agent_id UUID REFERENCES public.agents(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(date, agent_id)
);

-- Create vacation_balance table
CREATE TABLE public.vacation_balance (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE UNIQUE,
  initial_days INTEGER NOT NULL DEFAULT 20,
  monthly_increment DECIMAL(4,2) NOT NULL DEFAULT 1.66,
  current_balance DECIMAL(6,2) NOT NULL DEFAULT 20,
  last_updated_month DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create hours table (replacement for working_hours)
CREATE TABLE public.hours (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  plus_minus_hours DECIMAL(6,2) NOT NULL DEFAULT 0,
  updated_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all new tables
ALTER TABLE public.project_teamleaders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_balance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hours ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for schedules (updated structure)
CREATE POLICY "HR can manage all schedules" 
ON public.schedules 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Teamleaders can manage their project schedules" 
ON public.schedules 
FOR ALL 
USING (project_id IN (
  SELECT pt.project_id 
  FROM public.project_teamleaders pt 
  WHERE pt.teamleader_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
))
WITH CHECK (project_id IN (
  SELECT pt.project_id 
  FROM public.project_teamleaders pt 
  WHERE pt.teamleader_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
));

CREATE POLICY "Agents can view their project schedules" 
ON public.schedules 
FOR SELECT 
USING (project_id IN (
  SELECT pa.project_id 
  FROM public.project_agents pa 
  JOIN public.agents a ON pa.agent_id = a.id 
  WHERE a.user_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
));

-- Create RLS policies for project_teamleaders
CREATE POLICY "HR can manage all project teamleaders" 
ON public.project_teamleaders 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Teamleaders can view their assignments" 
ON public.project_teamleaders 
FOR SELECT 
USING (teamleader_id = (SELECT id FROM public.users WHERE user_id = auth.uid()));

-- Create RLS policies for project_agents
CREATE POLICY "HR can manage all project agents" 
ON public.project_agents 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Teamleaders can manage their project agents" 
ON public.project_agents 
FOR ALL 
USING (project_id IN (
  SELECT pt.project_id 
  FROM public.project_teamleaders pt 
  WHERE pt.teamleader_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
));

CREATE POLICY "Agents can view their project assignments" 
ON public.project_agents 
FOR SELECT 
USING (agent_id = (SELECT a.id FROM public.agents a WHERE a.user_id = (SELECT id FROM public.users WHERE user_id = auth.uid())));

-- Create RLS policies for sales_configs
CREATE POLICY "HR can manage all sales configs" 
ON public.sales_configs 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Teamleaders can view their project configs" 
ON public.sales_configs 
FOR SELECT 
USING (project_id IN (
  SELECT pt.project_id 
  FROM public.project_teamleaders pt 
  WHERE pt.teamleader_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
));

CREATE POLICY "Agents can view their project configs" 
ON public.sales_configs 
FOR SELECT 
USING (project_id IN (
  SELECT pa.project_id 
  FROM public.project_agents pa 
  JOIN public.agents a ON pa.agent_id = a.id 
  WHERE a.user_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
));

-- Create RLS policies for sales_data
CREATE POLICY "HR can view all sales data" 
ON public.sales_data 
FOR SELECT 
USING (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Teamleaders can manage their agents' sales data" 
ON public.sales_data 
FOR ALL 
USING (project_id IN (
  SELECT pt.project_id 
  FROM public.project_teamleaders pt 
  WHERE pt.teamleader_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
))
WITH CHECK (project_id IN (
  SELECT pt.project_id 
  FROM public.project_teamleaders pt 
  WHERE pt.teamleader_id = (SELECT id FROM public.users WHERE user_id = auth.uid())
));

CREATE POLICY "Agents can view their own sales data" 
ON public.sales_data 
FOR SELECT 
USING (agent_id = (SELECT a.id FROM public.agents a WHERE a.user_id = (SELECT id FROM public.users WHERE user_id = auth.uid())));

-- Create RLS policies for vacation_days
CREATE POLICY "HR can manage all vacation days" 
ON public.vacation_days 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Agents can view vacation days" 
ON public.vacation_days 
FOR SELECT 
USING (true);

-- Create RLS policies for vacation_balance
CREATE POLICY "HR can manage all vacation balances" 
ON public.vacation_balance 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Agents can view their own vacation balance" 
ON public.vacation_balance 
FOR SELECT 
USING (agent_id = (SELECT a.id FROM public.agents a WHERE a.user_id = (SELECT id FROM public.users WHERE user_id = auth.uid())));

-- Create RLS policies for hours
CREATE POLICY "HR can manage all hours" 
ON public.hours 
FOR ALL 
USING (has_role(auth.uid(), 'hr'::app_role))
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Agents can view their own hours" 
ON public.hours 
FOR SELECT 
USING (agent_id = (SELECT a.id FROM public.agents a WHERE a.user_id = (SELECT id FROM public.users WHERE user_id = auth.uid())));

-- Update existing RLS policies for users (formerly profiles)
DROP POLICY IF EXISTS "HR can view all profiles" ON public.users;
DROP POLICY IF EXISTS "HR can update all profiles" ON public.users;
DROP POLICY IF EXISTS "HR can insert profiles" ON public.users;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.users;

CREATE POLICY "HR can view all users" 
ON public.users 
FOR SELECT 
USING (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "HR can update all users" 
ON public.users 
FOR UPDATE 
USING (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "HR can insert users" 
ON public.users 
FOR INSERT 
WITH CHECK (has_role(auth.uid(), 'hr'::app_role));

CREATE POLICY "Users can view their own profile" 
ON public.users 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile" 
ON public.users 
FOR UPDATE 
USING (auth.uid() = user_id);

-- Create triggers for automatic updates
CREATE TRIGGER update_project_teamleaders_updated_at
BEFORE UPDATE ON public.project_teamleaders
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_project_agents_updated_at
BEFORE UPDATE ON public.project_agents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sales_configs_updated_at
BEFORE UPDATE ON public.sales_configs
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sales_data_updated_at
BEFORE UPDATE ON public.sales_data
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_vacation_days_updated_at
BEFORE UPDATE ON public.vacation_days
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_vacation_balance_updated_at
BEFORE UPDATE ON public.vacation_balance
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_hours_updated_at
BEFORE UPDATE ON public.hours
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert initial project "Freenet & Klarmobil"
INSERT INTO public.projects (name, description) 
VALUES ('Freenet & Klarmobil', 'Sales project for Freenet and Klarmobil categories') 
ON CONFLICT (name) DO NOTHING;

-- Insert sales configs for the project
INSERT INTO public.sales_configs (project_id, category_name, fields)
SELECT 
  p.id,
  'Freenet',
  '["Anrufe", "Sales", "Stornos", "Conversion Rate", "Netto Conversion Rate"]'::jsonb
FROM public.projects p 
WHERE p.name = 'Freenet & Klarmobil'
ON CONFLICT (project_id, category_name) DO NOTHING;

INSERT INTO public.sales_configs (project_id, category_name, fields)
SELECT 
  p.id,
  'Klarmobil',
  '["Anrufe", "Sales", "Stornos", "Conversion Rate", "Netto Conversion Rate"]'::jsonb
FROM public.projects p 
WHERE p.name = 'Freenet & Klarmobil'
ON CONFLICT (project_id, category_name) DO NOTHING;

-- Create function for automatic bonus calculation
CREATE OR REPLACE FUNCTION public.calculate_bonus(sales INTEGER, stornos INTEGER, anrufe INTEGER)
RETURNS DECIMAL(10,2)
LANGUAGE plpgsql
AS $$
DECLARE
  gueltige_vertraege INTEGER;
  ncr DECIMAL(6,2);
  bonus_per_contract DECIMAL(4,2);
BEGIN
  -- Calculate valid contracts
  gueltige_vertraege := sales - stornos;
  
  -- Calculate NCR (Netto Conversion Rate)
  IF anrufe > 0 THEN
    ncr := (gueltige_vertraege::DECIMAL / anrufe::DECIMAL) * 100;
  ELSE
    ncr := 0;
  END IF;
  
  -- Determine bonus per contract based on NCR
  IF ncr > 35 THEN
    bonus_per_contract := 2.50;
  ELSIF ncr >= 30 THEN
    bonus_per_contract := 1.25;
  ELSE
    bonus_per_contract := 0.50;
  END IF;
  
  -- Return total bonus
  RETURN gueltige_vertraege * bonus_per_contract;
END;
$$;

-- Create function for automatic vacation balance update
CREATE OR REPLACE FUNCTION public.update_vacation_balance()
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  balance_record RECORD;
  months_passed INTEGER;
  additional_days DECIMAL(6,2);
BEGIN
  FOR balance_record IN 
    SELECT * FROM public.vacation_balance 
    WHERE last_updated_month < date_trunc('month', CURRENT_DATE)
  LOOP
    -- Calculate months passed since last update
    months_passed := EXTRACT(MONTH FROM age(date_trunc('month', CURRENT_DATE), balance_record.last_updated_month));
    
    -- Calculate additional days to add
    additional_days := months_passed * balance_record.monthly_increment;
    
    -- Update balance
    UPDATE public.vacation_balance
    SET 
      current_balance = current_balance + additional_days,
      last_updated_month = date_trunc('month', CURRENT_DATE),
      updated_at = now()
    WHERE id = balance_record.id;
  END LOOP;
END;
$$;

-- Create trigger to automatically calculate bonus on sales_data insert/update
CREATE OR REPLACE FUNCTION public.auto_calculate_bonus()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Extract values from JSON data
  NEW.bonus_amount := public.calculate_bonus(
    (NEW.data->>'Sales')::INTEGER,
    (NEW.data->>'Stornos')::INTEGER,
    (NEW.data->>'Anrufe')::INTEGER
  );
  
  RETURN NEW;
END;
$$;

CREATE TRIGGER auto_calculate_bonus_trigger
BEFORE INSERT OR UPDATE ON public.sales_data
FOR EACH ROW
EXECUTE FUNCTION public.auto_calculate_bonus();