-- Update all existing agents without a tax_class to have tax_class = 1
UPDATE public.users 
SET tax_class = 1, updated_at = now()
WHERE role = 'AGENT' 
  AND (tax_class IS NULL);