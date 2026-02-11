-- Remove UNIQUE constraint to allow multiple entries per agent per month
ALTER TABLE salary_entries DROP CONSTRAINT IF EXISTS salary_entries_agent_id_month_key;