-- Add monthly_contract_hours column to users table
ALTER TABLE public.users 
ADD COLUMN monthly_contract_hours numeric DEFAULT 160;

COMMENT ON COLUMN public.users.monthly_contract_hours IS 'Monatliche Vertragsstunden des Agenten - wichtig für WMF Planung';