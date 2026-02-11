-- Part 1: Replace test data with realistic September work sessions
DELETE FROM work_sessions 
WHERE project_id = '26eb374e-7457-403a-a1f4-7c158f0087aa'
  AND date >= '2025-09-01' 
  AND date < '2025-10-01';

-- Ronita Bahtiri: Standard 8.5h shifts (08:00-16:30) for weekdays
WITH september_workdays AS (
  SELECT generate_series::date as work_date
  FROM generate_series('2025-09-01'::date, '2025-09-30'::date, '1 day'::interval)
  WHERE EXTRACT(ISODOW FROM generate_series) NOT IN (6, 7)
)
INSERT INTO work_sessions (agent_id, project_id, date, start_time, end_time, status, pause_large_total_minutes, pause_small_total_minutes)
SELECT 
  'fef067c6-8247-4a64-9a30-b9d8a4bce3b1'::uuid,
  '26eb374e-7457-403a-a1f4-7c158f0087aa'::uuid,
  work_date,
  (work_date + '08:00:00'::time)::timestamptz,
  (work_date + '16:30:00'::time)::timestamptz,
  'logged_out',
  30,
  0
FROM september_workdays
WHERE work_date != '2025-09-12'; -- Exclude sick day

-- agent3: Standard 8.5h shifts (09:30-18:00) for weekdays  
WITH september_workdays AS (
  SELECT generate_series::date as work_date
  FROM generate_series('2025-09-01'::date, '2025-09-30'::date, '1 day'::interval)
  WHERE EXTRACT(ISODOW FROM generate_series) NOT IN (6, 7)
)
INSERT INTO work_sessions (agent_id, project_id, date, start_time, end_time, status, pause_large_total_minutes, pause_small_total_minutes)
SELECT 
  'c908d491-e4d2-48a4-bb29-7b9dec9f5af0'::uuid,
  '26eb374e-7457-403a-a1f4-7c158f0087aa'::uuid,
  work_date,
  (work_date + '09:30:00'::time)::timestamptz,
  (work_date + '18:00:00'::time)::timestamptz,
  'logged_out',
  30,
  0
FROM september_workdays;

-- Add Ronita sick day
INSERT INTO sick_days (agent_id, date, marked_by, reason)
VALUES (
  'fef067c6-8247-4a64-9a30-b9d8a4bce3b1',
  '2025-09-12',
  (SELECT id FROM users WHERE role = 'WMF' LIMIT 1),
  'Krank'
)
ON CONFLICT (agent_id, date) DO NOTHING;

-- Part 2: Create auto-logout function
CREATE OR REPLACE FUNCTION public.auto_logout_stale_sessions()
RETURNS INTEGER 
LANGUAGE plpgsql 
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sessions_logged_out INTEGER := 0;
  session_rec RECORD;
BEGIN
  FOR session_rec IN 
    SELECT id, date
    FROM work_sessions
    WHERE date < CURRENT_DATE
      AND status != 'logged_out'
      AND end_time IS NULL
  LOOP
    UPDATE work_sessions
    SET 
      end_time = (session_rec.date + '20:00:00'::time)::timestamptz,
      status = 'logged_out'
    WHERE id = session_rec.id;
    
    sessions_logged_out := sessions_logged_out + 1;
  END LOOP;
  
  RETURN sessions_logged_out;
END;
$$;