-- Ensure required columns and defaults on sales table
-- Rename legacy columns already handled previously: anrufe->calls, stornos->cancellations
-- Set NOT NULL and defaults
ALTER TABLE public.sales
  ALTER COLUMN calls SET DEFAULT 0,
  ALTER COLUMN calls SET NOT NULL,
  ALTER COLUMN sales SET DEFAULT 0,
  ALTER COLUMN sales SET NOT NULL,
  ALTER COLUMN cancellations SET DEFAULT 0,
  ALTER COLUMN cancellations SET NOT NULL,
  ALTER COLUMN agent_id SET NOT NULL,
  ALTER COLUMN project_id SET NOT NULL;

-- Backfill teamleader_id from created_by if missing, then enforce NOT NULL
UPDATE public.sales s
SET teamleader_id = s.created_by
WHERE s.teamleader_id IS NULL AND s.created_by IS NOT NULL;

ALTER TABLE public.sales
  ALTER COLUMN teamleader_id SET NOT NULL;

-- Add foreign keys (drop if exist to avoid duplication)
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'sales_agent_id_fkey'
  ) THEN
    ALTER TABLE public.sales DROP CONSTRAINT sales_agent_id_fkey;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'sales_teamleader_id_fkey'
  ) THEN
    ALTER TABLE public.sales DROP CONSTRAINT sales_teamleader_id_fkey;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'sales_project_id_fkey'
  ) THEN
    ALTER TABLE public.sales DROP CONSTRAINT sales_project_id_fkey;
  END IF;
END $$;

ALTER TABLE public.sales
  ADD CONSTRAINT sales_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT sales_teamleader_id_fkey FOREIGN KEY (teamleader_id) REFERENCES public.users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT sales_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE RESTRICT;

-- Function to apply defaults and compute metrics
CREATE OR REPLACE FUNCTION public.apply_sales_defaults()
RETURNS TRIGGER AS $$
DECLARE
  _teamleader_id uuid;
  _calls numeric;
  _netto_contracts numeric;
BEGIN
  -- Set created_by if missing
  IF NEW.created_by IS NULL THEN
    NEW.created_by := public.get_current_user_id();
  END IF;

  -- Resolve teamleader_id from auth + project assignment
  IF NEW.teamleader_id IS NULL THEN
    SELECT u.id INTO _teamleader_id
    FROM public.users u
    JOIN public.project_teamleaders pt ON pt.teamleader_id = u.id
    WHERE u.auth_user_id = auth.uid()
      AND pt.project_id = NEW.project_id
    LIMIT 1;

    NEW.teamleader_id := COALESCE(_teamleader_id, NEW.teamleader_id);
  END IF;

  -- Normalize numeric inputs
  NEW.calls := GREATEST(COALESCE(NEW.calls, 0), 0);
  NEW.sales := GREATEST(COALESCE(NEW.sales, 0), 0);
  NEW.cancellations := GREATEST(COALESCE(NEW.cancellations, 0), 0);

  -- Compute metrics in DB
  _calls := NULLIF(NEW.calls::numeric, 0);
  NEW.conversion_rate := COALESCE((NEW.sales::numeric / _calls) * 100, 0);
  NEW.netto_conversion_rate := COALESCE(((NEW.sales::numeric - NEW.cancellations::numeric) / _calls) * 100, 0);

  _netto_contracts := (NEW.sales::numeric - NEW.cancellations::numeric);
  IF NEW.netto_conversion_rate > 35 THEN
    NEW.bonus_amount := _netto_contracts * 2.50;
  ELSIF NEW.netto_conversion_rate >= 30 THEN
    NEW.bonus_amount := _netto_contracts * 1.25;
  ELSE
    NEW.bonus_amount := _netto_contracts * 0.50;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public';

-- Replace existing triggers with unified trigger
DROP TRIGGER IF EXISTS trg_set_sales_teamleader_id ON public.sales;
DROP TRIGGER IF EXISTS trg_apply_sales_defaults ON public.sales;
CREATE TRIGGER trg_apply_sales_defaults
  BEFORE INSERT OR UPDATE ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.apply_sales_defaults();

-- RLS policies reinforcement (drop and recreate to ensure correctness)
DROP POLICY IF EXISTS "HR can manage all sales" ON public.sales;
DROP POLICY IF EXISTS "Teamleaders can insert sales for their project agents" ON public.sales;
DROP POLICY IF EXISTS "Teamleaders can view sales from their projects" ON public.sales;
DROP POLICY IF EXISTS "Teamleaders can update sales from their projects" ON public.sales;
DROP POLICY IF EXISTS "Agents can view their own sales" ON public.sales;

CREATE POLICY "HR can manage all sales"
ON public.sales
FOR ALL
USING (is_hr()) WITH CHECK (is_hr());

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
  AND EXISTS (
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
) WITH CHECK (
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
USING (agent_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()));