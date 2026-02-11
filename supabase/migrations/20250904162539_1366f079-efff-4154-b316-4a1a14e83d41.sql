-- Create some test vacation data for the agent
INSERT INTO public.vacations (agent_id, start_date, end_date, reason, status, hr_feedback)
VALUES 
  ('b8cdef0c-9cd4-409e-979c-0d6446686f89', '2024-12-20', '2024-12-27', 'Weihnachtsurlaub', 'approved', 'Genehmigt für die Feiertage'),
  ('b8cdef0c-9cd4-409e-979c-0d6446686f89', '2025-03-15', '2025-03-22', 'Osterurlaub', 'pending', NULL),
  ('b8cdef0c-9cd4-409e-979c-0d6446686f89', '2024-08-10', '2024-08-15', 'Sommerurlaub', 'rejected', 'Nicht genehmigt - zu viele Mitarbeiter im Urlaub');