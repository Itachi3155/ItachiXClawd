-- Add tax_class column to users table
ALTER TABLE public.users 
ADD COLUMN tax_class INTEGER DEFAULT NULL 
CHECK (tax_class IS NULL OR tax_class IN (1, 2));

COMMENT ON COLUMN public.users.tax_class IS 'Steuerklasse des Benutzers: 1 oder 2';