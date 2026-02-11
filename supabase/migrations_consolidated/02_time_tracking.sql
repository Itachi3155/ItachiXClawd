/*
  ============================================================================
  MIGRATION 02: TIME TRACKING SYSTEM
  ============================================================================
  
  Konsolidiert aus: Migrations rund um work_sessions, pauses, timestamping
  
  Enthält:
  - work_sessions (mit JSONB pauses für multiple Pausen)
  - work_plans (geplante Arbeitszeiten)
  - work_corrections (Audit-Log für Änderungen)
  - sick_days (Krankmeldungen)
  - auto_logout_warnings (Auto-Logout Warnungen)
  
  Features:
  - Pausenverwaltung mit unbegrenzten small/large pauses
  - Automatische Stunden-Berechnung via Trigger
  - Geplante Stunden aus shift_overrides, shift_plans, weekly_schedules
  - Audit-Trail für alle Korrekturen
*/

-- ============================================================================
-- TABLES
-- ============================================================================

-- Work sessions: Zeiterfassung für Agenten
CREATE TABLE public.work_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  start_time TIMESTAMP WITH TIME ZONE,
  end_time TIMESTAMP WITH TIME ZONE,
  status TEXT NOT NULL DEFAULT 'logged_out' CHECK (
    status IN ('logged_out', 'logged_in', 'small_pause', 'large_pause', 'finished')
  ),
  
  -- Pause arrays (JSONB for unlimited pauses)
  small_pauses JSONB DEFAULT '[]'::jsonb,
  large_pauses JSONB DEFAULT '[]'::jsonb,
  current_pause_start TIMESTAMP WITH TIME ZONE,
  
  -- Legacy pause fields (for backwards compatibility with first pause)
  pause_small_start TIMESTAMP WITH TIME ZONE,
  pause_small_end TIMESTAMP WITH TIME ZONE,
  pause_large_start TIMESTAMP WITH TIME ZONE,
  pause_large_end TIMESTAMP WITH TIME ZONE,
  pause_small_total_minutes INTEGER DEFAULT 0,
  pause_large_total_minutes INTEGER DEFAULT 0,
  
  -- Calculated hours (set by triggers)
  gross_hours NUMERIC DEFAULT 0,
  net_hours NUMERIC DEFAULT 0,
  planned_hours NUMERIC DEFAULT 0,
  delta_hours NUMERIC DEFAULT 0,
  
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Work plans: Geplante Arbeitszeiten
CREATE TABLE public.work_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  planned_start TIME NOT NULL,
  planned_end TIME NOT NULL,
  planned_hours NUMERIC NOT NULL,
  planned_break_duration INTEGER DEFAULT 30,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Work corrections: Audit-Log für manuelle Änderungen
CREATE TABLE public.work_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.work_sessions(id) ON DELETE CASCADE,
  teamleader_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  old_values JSONB NOT NULL,
  new_values JSONB NOT NULL,
  action_type TEXT NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Sick days: Krankmeldungen
CREATE TABLE public.sick_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  marked_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(agent_id, date)
);

-- Auto-logout warnings: Warnungen vor automatischem Logout
CREATE TABLE public.auto_logout_warnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.work_sessions(id) ON DELETE CASCADE,
  warning_type TEXT NOT NULL,
  warning_sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================

CREATE INDEX idx_work_sessions_agent_date ON public.work_sessions(agent_id, date);
CREATE INDEX idx_work_sessions_project_date ON public.work_sessions(project_id, date);
CREATE INDEX idx_work_sessions_status ON public.work_sessions(status);
CREATE INDEX idx_work_sessions_date ON public.work_sessions(date);
CREATE INDEX idx_work_plans_agent_date ON public.work_plans(agent_id, date);
CREATE INDEX idx_work_corrections_session ON public.work_corrections(session_id);
CREATE INDEX idx_sick_days_agent_date ON public.sick_days(agent_id, date);
CREATE INDEX idx_sick_days_date ON public.sick_days(date);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Calculate work hours for a session
CREATE OR REPLACE FUNCTION public.calculate_work_hours(session_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  session_record RECORD;
  gross_minutes NUMERIC;
  pause_small_minutes NUMERIC;
  pause_large_minutes NUMERIC;
  total_pause_minutes NUMERIC;
  productive_minutes NUMERIC;
  net_minutes NUMERIC;
  net_hours_calc NUMERIC;
  productive_hours_calc NUMERIC;
  planned_hours_value NUMERIC;
  delta_hours_calc NUMERIC;
BEGIN
  SELECT * INTO session_record FROM work_sessions WHERE id = session_id;
  
  IF session_record.start_time IS NULL OR session_record.end_time IS NULL THEN
    UPDATE work_sessions 
    SET 
      gross_hours = 0,
      net_hours = 0,
      productive_hours = 0,
      delta_hours = 0 - COALESCE(planned_hours, 0),
      updated_at = now()
    WHERE id = session_id;
    RETURN;
  END IF;
  
  -- Calculate gross hours (total time from start to end)
  gross_minutes := EXTRACT(EPOCH FROM (session_record.end_time - session_record.start_time)) / 60;
  
  -- Get pause totals from JSONB arrays (already in minutes)
  pause_small_minutes := COALESCE(session_record.pause_small_total_minutes, 0);
  pause_large_minutes := COALESCE(session_record.pause_large_total_minutes, 0);
  
  -- Productive hours = gross hours - ALL pauses (small + large)
  total_pause_minutes := pause_small_minutes + pause_large_minutes;
  productive_minutes := GREATEST(0, gross_minutes - total_pause_minutes);
  productive_hours_calc := productive_minutes / 60.0;
  
  -- Net hours = gross hours - large pause (small pause is paid)
  net_minutes := GREATEST(0, gross_minutes - pause_large_minutes);
  net_hours_calc := net_minutes / 60.0;
  
  -- Get planned hours (priority: shift_overrides > shift_plans > weekly_schedules)
  planned_hours_value := COALESCE(session_record.planned_hours, 8.0);
  
  -- Calculate delta (actual - planned)
  delta_hours_calc := net_hours_calc - planned_hours_value;
  
  UPDATE work_sessions 
  SET 
    gross_hours = gross_minutes / 60.0,
    net_hours = net_hours_calc,
    productive_hours = productive_hours_calc,
    planned_hours = planned_hours_value,
    delta_hours = delta_hours_calc,
    updated_at = now()
  WHERE id = session_id;
END;
$$;

-- Get current work session for an agent
CREATE OR REPLACE FUNCTION public.get_current_work_session(agent_user_id UUID)
RETURNS TABLE(
  id UUID,
  status TEXT,
  start_time TIMESTAMP WITH TIME ZONE,
  pause_small_start TIMESTAMP WITH TIME ZONE,
  pause_small_end TIMESTAMP WITH TIME ZONE,
  pause_large_start TIMESTAMP WITH TIME ZONE,
  pause_large_end TIMESTAMP WITH TIME ZONE,
  pause_small_total_minutes INTEGER,
  pause_large_total_minutes INTEGER,
  current_pause_start TIMESTAMP WITH TIME ZONE,
  end_time TIMESTAMP WITH TIME ZONE,
  agent_id UUID,
  project_id UUID,
  date DATE,
  gross_hours NUMERIC,
  net_hours NUMERIC,
  planned_hours NUMERIC,
  delta_hours NUMERIC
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
$$;

-- Get pause history for a session
CREATE OR REPLACE FUNCTION public.get_pause_history(p_session_id UUID)
RETURNS TABLE(
  pause_type TEXT,
  pause_number INTEGER,
  start_time TIMESTAMP WITH TIME ZONE,
  end_time TIMESTAMP WITH TIME ZONE,
  duration_seconds INTEGER,
  duration_display TEXT,
  is_active BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session RECORD;
  v_pause JSONB;
  v_counter INT;
BEGIN
  SELECT * INTO v_session FROM work_sessions WHERE id = p_session_id;
  
  IF NOT FOUND THEN
    RETURN;
  END IF;
  
  -- Process small pauses
  v_counter := 1;
  FOR v_pause IN SELECT * FROM jsonb_array_elements(COALESCE(v_session.small_pauses, '[]'::jsonb))
  LOOP
    pause_type := 'klein';
    pause_number := v_counter;
    start_time := (v_pause->>'start')::timestamptz;
    end_time := (v_pause->>'end')::timestamptz;
    is_active := (v_pause->>'end') IS NULL;
    
    IF is_active THEN
      duration_seconds := EXTRACT(EPOCH FROM (NOW() - start_time))::INT;
    ELSE
      duration_seconds := EXTRACT(EPOCH FROM (end_time - start_time))::INT;
    END IF;
    
    duration_display := TO_CHAR(duration_seconds / 3600, 'FM00') || ':' ||
                       TO_CHAR((duration_seconds % 3600) / 60, 'FM00') || ':' ||
                       TO_CHAR(duration_seconds % 60, 'FM00');
    v_counter := v_counter + 1;
    RETURN NEXT;
  END LOOP;
  
  -- Process large pauses
  v_counter := 1;
  FOR v_pause IN SELECT * FROM jsonb_array_elements(COALESCE(v_session.large_pauses, '[]'::jsonb))
  LOOP
    pause_type := 'gross';
    pause_number := v_counter;
    start_time := (v_pause->>'start')::timestamptz;
    end_time := (v_pause->>'end')::timestamptz;
    is_active := (v_pause->>'end') IS NULL;
    
    IF is_active THEN
      duration_seconds := EXTRACT(EPOCH FROM (NOW() - start_time))::INT;
    ELSE
      duration_seconds := EXTRACT(EPOCH FROM (end_time - start_time))::INT;
    END IF;
    
    duration_display := TO_CHAR(duration_seconds / 3600, 'FM00') || ':' ||
                       TO_CHAR((duration_seconds % 3600) / 60, 'FM00') || ':' ||
                       TO_CHAR(duration_seconds % 60, 'FM00');
    v_counter := v_counter + 1;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- Log work correction
CREATE OR REPLACE FUNCTION public.log_work_correction(
  p_session_id UUID,
  p_teamleader_id UUID,
  p_old_values JSONB,
  p_new_values JSONB,
  p_action_type TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  correction_id UUID;
BEGIN
  INSERT INTO public.work_corrections (
    session_id,
    teamleader_id,
    old_values,
    new_values,
    action_type
  ) VALUES (
    p_session_id,
    p_teamleader_id,
    p_old_values,
    p_new_values,
    p_action_type
  ) RETURNING id INTO correction_id;
  
  RETURN correction_id;
END;
$$;

-- Update work session with audit
CREATE OR REPLACE FUNCTION public.update_work_session_with_audit(
  p_session_id UUID,
  p_teamleader_id UUID,
  p_start_time TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_end_time TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_small_start TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_small_end TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_large_start TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_pause_large_end TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_status TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_record RECORD;
  new_values JSONB;
  old_values JSONB;
BEGIN
  SELECT * INTO old_record FROM work_sessions WHERE id = p_session_id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  old_values := to_jsonb(old_record);
  
  UPDATE work_sessions 
  SET 
    start_time = COALESCE(p_start_time, start_time),
    end_time = COALESCE(p_end_time, end_time),
    pause_small_start = COALESCE(p_pause_small_start, pause_small_start),
    pause_small_end = COALESCE(p_pause_small_end, pause_small_end),
    pause_large_start = COALESCE(p_pause_large_start, pause_large_start),
    pause_large_end = COALESCE(p_pause_large_end, pause_large_end),
    status = COALESCE(p_status, status),
    updated_at = now()
  WHERE id = p_session_id;
  
  SELECT to_jsonb(work_sessions.*) INTO new_values 
  FROM work_sessions 
  WHERE id = p_session_id;
  
  PERFORM public.log_work_correction(p_session_id, p_teamleader_id, old_values, new_values, 'update');
  PERFORM public.calculate_work_hours(p_session_id);
  
  RETURN TRUE;
END;
$$;

-- Delete work session with audit
CREATE OR REPLACE FUNCTION public.delete_work_session_with_audit(
  p_session_id UUID,
  p_teamleader_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_record RECORD;
  old_values JSONB;
BEGIN
  SELECT * INTO old_record FROM work_sessions WHERE id = p_session_id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  old_values := to_jsonb(old_record);
  PERFORM public.log_work_correction(p_session_id, p_teamleader_id, old_values, '{}'::jsonb, 'delete');
  DELETE FROM work_sessions WHERE id = p_session_id;
  
  RETURN TRUE;
END;
$$;

-- Mark agent as sick
CREATE OR REPLACE FUNCTION public.mark_agent_sick(
  p_agent_id UUID,
  p_date DATE,
  p_reason TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  marked_by_id UUID;
  sick_day_id UUID;
BEGIN
  SELECT id INTO marked_by_id FROM public.users WHERE auth_user_id = auth.uid();
  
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

-- Unmark agent as sick
CREATE OR REPLACE FUNCTION public.unmark_agent_sick(
  p_agent_id UUID,
  p_date DATE
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.sick_days WHERE agent_id = p_agent_id AND date = p_date;
  RETURN FOUND;
END;
$$;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Sync pause JSONB fields to legacy fields
CREATE OR REPLACE FUNCTION public.sync_pause_fields_from_jsonb()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Sync small_pauses → pause_small_start/end (only first pause for backwards compatibility)
  IF jsonb_array_length(COALESCE(NEW.small_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_small_start := (NEW.small_pauses->0->>'start')::TIMESTAMPTZ;
    NEW.pause_small_end := (NEW.small_pauses->0->>'end')::TIMESTAMPTZ;
  ELSE
    NEW.pause_small_start := NULL;
    NEW.pause_small_end := NULL;
  END IF;

  -- Sync large_pauses → pause_large_start/end (only first pause)
  IF jsonb_array_length(COALESCE(NEW.large_pauses, '[]'::jsonb)) > 0 THEN
    NEW.pause_large_start := (NEW.large_pauses->0->>'start')::TIMESTAMPTZ;
    NEW.pause_large_end := (NEW.large_pauses->0->>'end')::TIMESTAMPTZ;
  ELSE
    NEW.pause_large_start := NULL;
    NEW.pause_large_end := NULL;
  END IF;

  -- Calculate total pause time from JSONB (rounded to minutes)
  NEW.pause_small_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMPTZ - 
        (pause->>'start')::TIMESTAMPTZ
      )) / 60
    )::NUMERIC, 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.small_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  );

  NEW.pause_large_total_minutes := (
    SELECT COALESCE(ROUND(SUM(
      EXTRACT(EPOCH FROM (
        (pause->>'end')::TIMESTAMPTZ - 
        (pause->>'start')::TIMESTAMPTZ
      )) / 60
    )::NUMERIC, 0), 0)::INTEGER
    FROM jsonb_array_elements(COALESCE(NEW.large_pauses, '[]'::jsonb)) AS pause
    WHERE pause->>'end' IS NOT NULL
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_pause_fields
  BEFORE INSERT OR UPDATE ON public.work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_pause_fields_from_jsonb();

-- Update work session hours when end_time is set
CREATE OR REPLACE FUNCTION public.update_work_session_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.end_time IS NOT NULL AND (OLD.end_time IS NULL OR NEW.end_time != OLD.end_time) THEN
    PERFORM public.calculate_work_hours(NEW.id);
  END IF;
  
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_work_session_hours
  BEFORE UPDATE ON public.work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_work_session_hours();

-- Auto-logout stale sessions (runs via cron)
CREATE OR REPLACE FUNCTION public.auto_logout_stale_sessions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  session_count INTEGER := 0;
BEGIN
  UPDATE work_sessions
  SET 
    end_time = start_time + INTERVAL '12 hours',
    status = 'finished'
  WHERE status NOT IN ('logged_out', 'finished')
    AND start_time < NOW() - INTERVAL '12 hours'
  RETURNING id INTO session_count;
  
  RETURN session_count;
END;
$$;

-- ============================================================================
-- ENABLE ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE public.work_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sick_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auto_logout_warnings ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.work_sessions IS 'Time tracking sessions with unlimited pause support via JSONB';
COMMENT ON COLUMN public.work_sessions.small_pauses IS 'Array of small pauses (paid, max 30min each): [{"start": "...", "end": "..."}]';
COMMENT ON COLUMN public.work_sessions.large_pauses IS 'Array of large pauses (unpaid, 30min each): [{"start": "...", "end": "..."}]';
COMMENT ON FUNCTION public.calculate_work_hours(UUID) IS 'Calculates gross/net/delta hours for a work session';
COMMENT ON FUNCTION public.get_pause_history(UUID) IS 'Returns detailed pause history for a session';