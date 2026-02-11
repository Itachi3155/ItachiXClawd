-- Create weekly schedules table
CREATE TABLE public.weekly_schedules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id UUID NOT NULL,
  week_start DATE NOT NULL,
  shift_type TEXT NOT NULL CHECK (shift_type IN ('frueh', 'mittel', 'spaet')),
  break_start TIME NOT NULL,
  break_end TIME NOT NULL,
  day_off INTEGER NOT NULL CHECK (day_off BETWEEN 1 AND 6), -- 1=Monday, 6=Saturday
  created_by UUID NOT NULL,
  modified_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  modified_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, week_start)
);

-- Enable RLS
ALTER TABLE public.weekly_schedules ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Teamleaders can manage their agents' schedules" 
ON public.weekly_schedules 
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

CREATE POLICY "Agents can view their own schedules" 
ON public.weekly_schedules 
FOR SELECT 
USING (
  agent_id IN (
    SELECT id FROM users WHERE auth_user_id = auth.uid()
  )
);

CREATE POLICY "HR can manage all schedules" 
ON public.weekly_schedules 
FOR ALL 
USING (is_hr());

-- Create function to clean up old schedules
CREATE OR REPLACE FUNCTION public.cleanup_old_schedules()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.weekly_schedules 
  WHERE week_start < CURRENT_DATE - INTERVAL '7 days';
END;
$$;

-- Create trigger for updated_at
CREATE TRIGGER update_weekly_schedules_updated_at
  BEFORE UPDATE ON public.weekly_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to get shift times
CREATE OR REPLACE FUNCTION public.get_shift_times(shift_type TEXT)
RETURNS TABLE(start_time TIME, end_time TIME)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 
    CASE 
      WHEN shift_type = 'frueh' THEN '08:00'::TIME
      WHEN shift_type = 'mittel' THEN '09:30'::TIME
      WHEN shift_type = 'spaet' THEN '11:30'::TIME
    END as start_time,
    CASE 
      WHEN shift_type = 'frueh' THEN '16:30'::TIME
      WHEN shift_type = 'mittel' THEN '18:00'::TIME
      WHEN shift_type = 'spaet' THEN '20:00'::TIME
    END as end_time;
$$;