-- Remove the RLS policy that allows agents to view teammates in same project
DROP POLICY IF EXISTS "Agents can view teammates in same project" ON public.users;