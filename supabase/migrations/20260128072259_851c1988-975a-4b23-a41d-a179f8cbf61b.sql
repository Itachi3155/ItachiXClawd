-- Performance-Indizes fuer haeufige Abfragen
-- Diese Indizes beschleunigen die RLS-Policy-Pruefungen und Filteroperationen

-- Index fuer work_sessions: Haeufigste Filterung nach date und project_id
CREATE INDEX IF NOT EXISTS idx_work_sessions_date_project 
ON public.work_sessions(date, project_id);

-- Index fuer work_sessions: Agent-spezifische Abfragen nach Datum
CREATE INDEX IF NOT EXISTS idx_work_sessions_agent_date 
ON public.work_sessions(agent_id, date);

-- Index fuer notifications: Filter nach agent_id und read-Status
CREATE INDEX IF NOT EXISTS idx_notifications_agent_read 
ON public.notifications(agent_id, read);

-- Index fuer shift_overrides: Agent-spezifische Schicht-Abfragen
CREATE INDEX IF NOT EXISTS idx_shift_overrides_agent_date 
ON public.shift_overrides(agent_id, date);

-- Index fuer weekly_schedules: Schnellere Wochenplan-Abfragen
CREATE INDEX IF NOT EXISTS idx_weekly_schedules_agent_week 
ON public.weekly_schedules(agent_id, week_start);

-- Index fuer vacations: Status-basierte Filterung
CREATE INDEX IF NOT EXISTS idx_vacations_project_status 
ON public.vacations(project_id, status);

-- Index fuer sick_requests: Status-basierte Filterung
CREATE INDEX IF NOT EXISTS idx_sick_requests_project_status 
ON public.sick_requests(project_id, status);