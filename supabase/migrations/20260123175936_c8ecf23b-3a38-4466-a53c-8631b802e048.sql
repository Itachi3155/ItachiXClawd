-- ============================================================================
-- SECURITY FIX: Address 3 error-level security findings
-- ============================================================================

-- 1. FIX: work_corrections_permissive_insert
-- Remove the overly permissive "System can insert corrections" policy
-- Keep the WMF policy which properly validates the role
DROP POLICY IF EXISTS "System can insert corrections" ON public.work_corrections;

-- Add a more restrictive policy for Teamleaders (in addition to WMF)
-- This ensures only authorized users can insert corrections
CREATE POLICY "Teamleaders can create work corrections"
ON public.work_corrections
FOR INSERT
WITH CHECK (
  teamleader_id IN (
    SELECT u.id FROM users u 
    WHERE u.auth_user_id = auth.uid() 
    AND u.role IN ('TEAMLEADER', 'HR')
  )
);

-- 2. FIX: users_table_public_exposure
-- Ensure only authenticated users can access the users table
-- Note: The existing RLS policies already require auth.uid() checks,
-- but we add an explicit deny for anonymous access by using a role check
-- We'll create a policy that explicitly requires authentication
DROP POLICY IF EXISTS "Block anonymous access to users" ON public.users;
CREATE POLICY "Block anonymous access to users"
ON public.users
FOR SELECT
USING (auth.role() = 'authenticated');

-- 3. FIX: salary_entries_public_exposure  
-- Ensure only authenticated users can access salary entries
DROP POLICY IF EXISTS "Block anonymous access to salary_entries" ON public.salary_entries;
CREATE POLICY "Block anonymous access to salary_entries"
ON public.salary_entries
FOR SELECT
USING (auth.role() = 'authenticated');