-- Modify sales table structure and add new columns
ALTER TABLE public.sales RENAME COLUMN anrufe TO calls;
ALTER TABLE public.sales RENAME COLUMN stornos TO cancellations;

-- Add teamleader_id column
ALTER TABLE public.sales ADD COLUMN teamleader_id uuid;

-- Create function to automatically set teamleader_id for sales entries
CREATE OR REPLACE FUNCTION public.set_sales_teamleader_id()
RETURNS TRIGGER AS $$
BEGIN
  -- Only set teamleader_id if not already set and user is a teamleader
  IF NEW.teamleader_id IS NULL THEN
    SELECT id INTO NEW.teamleader_id 
    FROM public.users 
    WHERE auth_user_id = auth.uid() AND role = 'TEAMLEADER';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public';

-- Create trigger to automatically set teamleader_id
DROP TRIGGER IF EXISTS trg_set_sales_teamleader_id ON public.sales;
CREATE TRIGGER trg_set_sales_teamleader_id
  BEFORE INSERT ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.set_sales_teamleader_id();

-- Drop existing RLS policies
DROP POLICY IF EXISTS "HR can view all sales" ON public.sales;
DROP POLICY IF EXISTS "Teamleaders can manage their project sales" ON public.sales;
DROP POLICY IF EXISTS "Agents can view their own sales" ON public.sales;

-- Create new RLS policies
CREATE POLICY "HR can manage all sales" 
ON public.sales 
FOR ALL 
USING (is_hr());

CREATE POLICY "Teamleaders can insert sales for their project agents" 
ON public.sales 
FOR INSERT 
WITH CHECK (
  EXISTS (
    SELECT 1 
    FROM public.project_teamleaders pt
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid() 
    AND pt.project_id = public.sales.project_id
  )
  AND
  EXISTS (
    SELECT 1 
    FROM public.project_agents pa
    WHERE pa.project_id = public.sales.project_id 
    AND pa.agent_id = public.sales.agent_id
  )
);

CREATE POLICY "Teamleaders can view sales from their projects" 
ON public.sales 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 
    FROM public.project_teamleaders pt
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid() 
    AND pt.project_id = public.sales.project_id
  )
);

CREATE POLICY "Teamleaders can update sales from their projects" 
ON public.sales 
FOR UPDATE 
USING (
  EXISTS (
    SELECT 1 
    FROM public.project_teamleaders pt
    JOIN public.users u ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid() 
    AND pt.project_id = public.sales.project_id
  )
);

CREATE POLICY "Agents can view their own sales" 
ON public.sales 
FOR SELECT 
USING (
  agent_id IN (
    SELECT id FROM public.users WHERE auth_user_id = auth.uid()
  )
);