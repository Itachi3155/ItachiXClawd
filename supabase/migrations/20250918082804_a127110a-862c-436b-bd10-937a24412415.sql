-- Add planned hours and delta fields to work_sessions
ALTER TABLE public.work_sessions 
ADD COLUMN planned_hours NUMERIC DEFAULT 0,
ADD COLUMN delta_hours NUMERIC DEFAULT 0;

-- Create work_plans table for storing planned work schedules
CREATE TABLE public.work_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL,
  project_id UUID NOT NULL,
  date DATE NOT NULL,
  planned_start TIME NOT NULL,
  planned_end TIME NOT NULL,
  planned_break_duration INTEGER DEFAULT 30, -- minutes
  planned_hours NUMERIC NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, date)
);

-- Enable RLS on work_plans
ALTER TABLE public.work_plans ENABLE ROW LEVEL SECURITY;

-- RLS Policies for work_plans
CREATE POLICY "Agents can view their own work plans" 
ON public.work_plans 
FOR SELECT 
USING (agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

CREATE POLICY "Teamleaders can manage their project agents' work plans" 
ON public.work_plans 
FOR ALL 
USING (agent_id IN (
  SELECT pa.agent_id
  FROM project_agents pa
  JOIN project_teamleaders pt ON pa.project_id = pt.project_id
  JOIN users u ON pt.teamleader_id = u.id
  WHERE u.auth_user_id = auth.uid()
));

CREATE POLICY "HR can manage all work plans" 
ON public.work_plans 
FOR ALL 
USING (is_hr());

-- Update calculate_work_hours function to include plan vs actual calculation
CREATE OR REPLACE FUNCTION public.calculate_work_hours(session_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  session_record RECORD;
  gross_minutes NUMERIC;
  pause_small_minutes NUMERIC;
  pause_large_minutes NUMERIC;
  net_minutes NUMERIC;
  net_hours_calc NUMERIC;
  planned_hours_value NUMERIC;
  delta_hours_calc NUMERIC;
BEGIN
  SELECT * INTO session_record FROM work_sessions WHERE id = session_id;
  
  IF session_record.start_time IS NULL OR session_record.end_time IS NULL THEN
    RETURN;
  END IF;
  
  -- Calculate gross hours (total time from start to end)
  gross_minutes := EXTRACT(EPOCH FROM (session_record.end_time - session_record.start_time)) / 60;
  
  -- Calculate small pause duration (max 30 minutes, paid)
  pause_small_minutes := 0;
  IF session_record.pause_small_start IS NOT NULL AND session_record.pause_small_end IS NOT NULL THEN
    pause_small_minutes := LEAST(30, EXTRACT(EPOCH FROM (session_record.pause_small_end - session_record.pause_small_start)) / 60);
  END IF;
  
  -- Calculate large pause duration (30 minutes, unpaid)
  pause_large_minutes := 0;
  IF session_record.pause_large_start IS NOT NULL AND session_record.pause_large_end IS NOT NULL THEN
    pause_large_minutes := 30; -- Fixed 30 minutes
  END IF;
  
  -- Net hours = gross hours - large pause (small pause is paid)
  net_minutes := gross_minutes - pause_large_minutes;
  net_hours_calc := net_minutes / 60.0;
  
  -- Get planned hours for this date and agent
  SELECT planned_hours INTO planned_hours_value
  FROM work_plans 
  WHERE agent_id = session_record.agent_id 
  AND date = session_record.date;
  
  -- If no plan exists, set planned hours to 8.0 (default workday)
  planned_hours_value := COALESCE(planned_hours_value, 8.0);
  
  -- Calculate delta (actual - planned)
  delta_hours_calc := net_hours_calc - planned_hours_value;
  
  UPDATE work_sessions 
  SET 
    gross_hours = gross_minutes / 60.0,
    net_hours = net_hours_calc,
    planned_hours = planned_hours_value,
    delta_hours = delta_hours_calc,
    updated_at = now()
  WHERE id = session_id;
END;
$$;

-- Function to get work summary with plan vs actual for an agent
CREATE OR REPLACE FUNCTION public.get_work_summary(
  p_agent_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE(
  total_sessions INTEGER,
  total_planned_hours NUMERIC,
  total_actual_hours NUMERIC,
  total_delta_hours NUMERIC,
  avg_planned_hours NUMERIC,
  avg_actual_hours NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    COUNT(*)::INTEGER as total_sessions,
    COALESCE(SUM(planned_hours), 0) as total_planned_hours,
    COALESCE(SUM(net_hours), 0) as total_actual_hours,
    COALESCE(SUM(delta_hours), 0) as total_delta_hours,
    COALESCE(AVG(planned_hours), 0) as avg_planned_hours,
    COALESCE(AVG(net_hours), 0) as avg_actual_hours
  FROM work_sessions
  WHERE agent_id = p_agent_id
  AND date BETWEEN p_start_date AND p_end_date
  AND start_time IS NOT NULL;
$$;

-- Function to get team work summary for teamleaders
CREATE OR REPLACE FUNCTION public.get_team_work_summary(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE(
  agent_id UUID,
  agent_name TEXT,
  total_planned_hours NUMERIC,
  total_actual_hours NUMERIC,
  total_delta_hours NUMERIC,
  sessions_count INTEGER
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    ws.agent_id,
    u.name as agent_name,
    COALESCE(SUM(ws.planned_hours), 0) as total_planned_hours,
    COALESCE(SUM(ws.net_hours), 0) as total_actual_hours,
    COALESCE(SUM(ws.delta_hours), 0) as total_delta_hours,
    COUNT(*)::INTEGER as sessions_count
  FROM work_sessions ws
  JOIN users u ON ws.agent_id = u.id
  WHERE ws.agent_id IN (
    SELECT pa.agent_id
    FROM project_agents pa
    JOIN project_teamleaders pt ON pa.project_id = pt.project_id
    JOIN users tl ON pt.teamleader_id = tl.id
    WHERE tl.auth_user_id = auth.uid()
  )
  AND ws.date BETWEEN p_start_date AND p_end_date
  AND ws.start_time IS NOT NULL
  GROUP BY ws.agent_id, u.name
  ORDER BY u.name;
$$;