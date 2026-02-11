-- Create trigger to populate public.users on auth signups
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill missing users from existing auth.users (normalize role to enum values)
INSERT INTO public.users (auth_user_id, name, email, role)
SELECT 
  au.id AS auth_user_id,
  COALESCE(au.raw_user_meta_data ->> 'name', au.email) AS name,
  au.email,
  COALESCE(
    NULLIF(UPPER(au.raw_user_meta_data ->> 'role'), '')::user_role,
    'AGENT'::user_role
  ) AS role
FROM auth.users au
LEFT JOIN public.users u ON u.auth_user_id = au.id
WHERE u.auth_user_id IS NULL;

-- Backfill working_hours for agents missing entries
INSERT INTO public.working_hours (agent_id)
SELECT u.id
FROM public.users u
LEFT JOIN public.working_hours wh ON wh.agent_id = u.id
WHERE wh.agent_id IS NULL AND u.role = 'AGENT';