-- Add sick marking functionality and planned schedule view
CREATE TABLE IF NOT EXISTS public.sick_days (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL,
  date DATE NOT NULL,
  marked_by UUID NOT NULL,
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, date)
);

-- Enable RLS for sick_days
ALTER TABLE public.sick_days ENABLE ROW LEVEL SECURITY;

-- RLS policies for sick_days
CREATE POLICY "HR can manage all sick days" 
ON public.sick_days 
FOR ALL 
USING (is_hr());

CREATE POLICY "Teamleaders can manage sick days for their agents" 
ON public.sick_days 
FOR ALL 
USING (
  agent_id IN (
    SELECT pa.agent_id 
    FROM project_agents pa 
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id 
    JOIN users u ON pt.teamleader_id = u.id 
    WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "Agents can view their own sick days" 
ON public.sick_days 
FOR SELECT 
USING (
  agent_id IN (
    SELECT id FROM users WHERE auth_user_id = auth.uid()
  )
);

-- Function to get planned vs actual work status for a given date
CREATE OR REPLACE FUNCTION public.get_team_work_status(p_date DATE)
RETURNS TABLE(
  agent_id UUID,
  agent_name TEXT,
  shift_type TEXT,
  shift_start TIME,
  shift_end TIME,
  planned_hours NUMERIC,
  is_day_off BOOLEAN,
  actual_start_time TIMESTAMP WITH TIME ZONE,
  actual_end_time TIMESTAMP WITH TIME ZONE,
  actual_hours NUMERIC,
  status TEXT,
  is_sick BOOLEAN,
  sick_reason TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN QUERY
  WITH agent_list AS (
    SELECT DISTINCT
      u.id as agent_id,
      u.name as agent_name
    FROM users u
    JOIN project_agents pa ON u.id = pa.agent_id
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users tl ON pt.teamleader_id = tl.id
    WHERE tl.auth_user_id = auth.uid()
    AND u.role = 'AGENT'
  ),
  schedule_info AS (
    SELECT 
      al.agent_id,
      al.agent_name,
      ws.shift_type,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN '08:00'::TIME
        WHEN ws.shift_type = 'mittel' THEN '09:30'::TIME
        WHEN ws.shift_type = 'spaet' THEN '11:30'::TIME
        ELSE ws.shift_start
      END as shift_start,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN '16:30'::TIME
        WHEN ws.shift_type = 'mittel' THEN '18:00'::TIME
        WHEN ws.shift_type = 'spaet' THEN '20:00'::TIME
        ELSE ws.shift_end
      END as shift_end,
      CASE 
        WHEN ws.shift_type = 'frueh' THEN 8.0
        WHEN ws.shift_type = 'mittel' THEN 8.0
        WHEN ws.shift_type = 'spaet' THEN 8.0
        WHEN ws.shift_type = 'teilzeit' THEN 6.0
        ELSE 8.0
      END as planned_hours,
      EXTRACT(DOW FROM p_date) = ws.day_off as is_day_off
    FROM agent_list al
    LEFT JOIN weekly_schedules ws ON al.agent_id = ws.agent_id
      AND p_date >= ws.week_start
      AND p_date < ws.week_start + INTERVAL '7 days'
  ),
  work_sessions_info AS (
    SELECT 
      si.agent_id,
      si.agent_name,
      si.shift_type,
      si.shift_start,
      si.shift_end,
      si.planned_hours,
      si.is_day_off,
      wss.start_time as actual_start_time,
      wss.end_time as actual_end_time,
      COALESCE(wss.net_hours, 0) as actual_hours,
      COALESCE(wss.status, 'not_started') as status
    FROM schedule_info si
    LEFT JOIN work_sessions wss ON si.agent_id = wss.agent_id AND wss.date = p_date
  )
  SELECT 
    wsi.agent_id,
    wsi.agent_name,
    COALESCE(wsi.shift_type, 'nicht_geplant') as shift_type,
    wsi.shift_start,
    wsi.shift_end,
    COALESCE(wsi.planned_hours, 0) as planned_hours,
    COALESCE(wsi.is_day_off, false) as is_day_off,
    wsi.actual_start_time,
    wsi.actual_end_time,
    wsi.actual_hours,
    wsi.status,
    CASE WHEN sd.id IS NOT NULL THEN true ELSE false END as is_sick,
    sd.reason as sick_reason
  FROM work_sessions_info wsi
  LEFT JOIN sick_days sd ON wsi.agent_id = sd.agent_id AND sd.date = p_date
  ORDER BY wsi.agent_name;
END;
$$;

-- Function to mark agent as sick
CREATE OR REPLACE FUNCTION public.mark_agent_sick(
  p_agent_id UUID,
  p_date DATE,
  p_reason TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  marked_by_id UUID;
  sick_day_id UUID;
BEGIN
  -- Get the current user's ID
  SELECT id INTO marked_by_id
  FROM public.users
  WHERE auth_user_id = auth.uid();
  
  -- Insert sick day record
  INSERT INTO public.sick_days (agent_id, date, marked_by, reason)
  VALUES (p_agent_id, p_date, marked_by_id, p_reason)
  ON CONFLICT (agent_id, date) 
  DO UPDATE SET 
    marked_by = marked_by_id,
    reason = p_reason,
    updated_at = now()
  RETURNING id INTO sick_day_id;
  
  RETURN sick_day_id;
END;
$$;

-- Function to remove sick day marking
CREATE OR REPLACE FUNCTION public.unmark_agent_sick(
  p_agent_id UUID,
  p_date DATE
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  DELETE FROM public.sick_days
  WHERE agent_id = p_agent_id AND date = p_date;
  
  RETURN FOUND;
END;
$$;