-- Change pause total minutes columns from integer to numeric for seconds precision
ALTER TABLE work_sessions 
ALTER COLUMN pause_small_total_minutes TYPE NUMERIC USING pause_small_total_minutes::numeric,
ALTER COLUMN pause_large_total_minutes TYPE NUMERIC USING pause_large_total_minutes::numeric;