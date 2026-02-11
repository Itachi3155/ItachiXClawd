-- Create work_sessions table for time tracking
CREATE TABLE public.work_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL,
  project_id UUID NOT NULL, 
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  start_time TIMESTAMP WITH TIME ZONE,
  end_time TIMESTAMP WITH TIME ZONE,
  pause_small_start TIMESTAMP WITH TIME ZONE,
  pause_small_end TIMESTAMP WITH TIME ZONE,
  pause_large_start TIMESTAMP WITH TIME ZONE, 
  pause_large_end TIMESTAMP WITH TIME ZONE,
  status TEXT NOT NULL DEFAULT 'logged_out' CHECK (status IN ('working', 'pause_small', 'pause_large', 'logged_out')),
  net_hours NUMERIC DEFAULT 0,
  gross_hours NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, date)
);

-- Enable RLS
ALTER TABLE public.work_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Agents can view their own work sessions" 
ON public.work_sessions 
FOR SELECT 
USING (agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

CREATE POLICY "Agents can manage their own work sessions" 
ON public.work_sessions 
FOR ALL 
USING (agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

CREATE POLICY "Teamleaders can view their project agents' sessions" 
ON public.work_sessions 
FOR SELECT 
USING (agent_id IN (
  SELECT pa.agent_id
  FROM project_agents pa
  JOIN project_teamleaders pt ON pa.project_id = pt.project_id
  JOIN users u ON pt.teamleader_id = u.id
  WHERE u.auth_user_id = auth.uid()
));

CREATE POLICY "HR can view all work sessions" 
ON public.work_sessions 
FOR ALL 
USING (is_hr());

-- Function to calculate work hours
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
  
  UPDATE work_sessions 
  SET 
    gross_hours = gross_minutes / 60.0,
    net_hours = net_minutes / 60.0,
    updated_at = now()
  WHERE id = session_id;
END;
$$;

-- Trigger to calculate hours when session ends
CREATE OR REPLACE FUNCTION public.update_work_session_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Calculate hours when end_time is set
  IF NEW.end_time IS NOT NULL AND (OLD.end_time IS NULL OR NEW.end_time != OLD.end_time) THEN
    PERFORM public.calculate_work_hours(NEW.id);
  END IF;
  
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_work_session_hours_trigger
  BEFORE UPDATE ON public.work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_work_session_hours();

-- Function to get current work session for an agent
CREATE OR REPLACE FUNCTION public.get_current_work_session(agent_user_id UUID)
RETURNS TABLE(
  id UUID,
  status TEXT,
  start_time TIMESTAMP WITH TIME ZONE,
  pause_small_start TIMESTAMP WITH TIME ZONE,
  pause_small_end TIMESTAMP WITH TIME ZONE,
  pause_large_start TIMESTAMP WITH TIME ZONE,
  pause_large_end TIMESTAMP WITH TIME ZONE
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    ws.id,
    ws.status,
    ws.start_time,
    ws.pause_small_start,
    ws.pause_small_end,
    ws.pause_large_start,
    ws.pause_large_end
  FROM work_sessions ws
  WHERE ws.agent_id = agent_user_id 
  AND ws.date = CURRENT_DATE
  LIMIT 1;
$$;