-- Create RPC function to get agents for current teamleader
CREATE OR REPLACE FUNCTION public.get_agents_for_teamleader()
RETURNS TABLE(
  agent_id uuid,
  agent_name text,
  agent_email text,
  plus_minus_hours numeric,
  remaining_vacation_days integer
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT DISTINCT
    u.id as agent_id,
    u.name as agent_name,
    u.email as agent_email,
    COALESCE(wh.plus_minus_hours, 0) as plus_minus_hours,
    COALESCE(wh.remaining_vacation_days, 20) as remaining_vacation_days
  FROM users u
  INNER JOIN project_agents pa ON u.id = pa.agent_id
  INNER JOIN project_teamleaders pt ON pa.project_id = pt.project_id
  INNER JOIN users tl ON pt.teamleader_id = tl.id
  LEFT JOIN working_hours wh ON u.id = wh.agent_id
  WHERE tl.auth_user_id = auth.uid()
  ORDER BY u.name;
$$;