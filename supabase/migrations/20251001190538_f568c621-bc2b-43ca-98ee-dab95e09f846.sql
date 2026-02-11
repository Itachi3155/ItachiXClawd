-- Drop and recreate the get_current_work_session function with new fields
DROP FUNCTION public.get_current_work_session(uuid);

CREATE OR REPLACE FUNCTION public.get_current_work_session(agent_user_id uuid)
 RETURNS TABLE(
   id uuid, 
   status text, 
   start_time timestamp with time zone, 
   pause_small_start timestamp with time zone, 
   pause_small_end timestamp with time zone, 
   pause_large_start timestamp with time zone, 
   pause_large_end timestamp with time zone,
   pause_small_total_minutes integer,
   pause_large_total_minutes integer,
   current_pause_start timestamp with time zone,
   end_time timestamp with time zone,
   agent_id uuid,
   project_id uuid,
   date date,
   gross_hours numeric,
   net_hours numeric,
   planned_hours numeric,
   delta_hours numeric
 )
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    ws.id,
    ws.status,
    ws.start_time,
    ws.pause_small_start,
    ws.pause_small_end,
    ws.pause_large_start,
    ws.pause_large_end,
    ws.pause_small_total_minutes,
    ws.pause_large_total_minutes,
    ws.current_pause_start,
    ws.end_time,
    ws.agent_id,
    ws.project_id,
    ws.date,
    ws.gross_hours,
    ws.net_hours,
    ws.planned_hours,
    ws.delta_hours
  FROM work_sessions ws
  WHERE ws.agent_id = agent_user_id 
  AND ws.date = CURRENT_DATE
  ORDER BY ws.created_at DESC
  LIMIT 1;
$function$