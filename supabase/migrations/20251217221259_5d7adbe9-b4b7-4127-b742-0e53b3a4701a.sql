-- Delete the problematic work session with unrealistic 605+ delta_hours
-- Session from 2025-10-20 that was never properly closed and ran until 2025-11-15

DELETE FROM work_sessions 
WHERE id = '9abbb78c-f1ec-42ed-8d34-d3c6aeaa5b83'
  AND date = '2025-10-20'
  AND delta_hours > 600;