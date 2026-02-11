-- Update CHECK constraints to accept new shift type values
-- We'll keep both old and new values for backward compatibility

-- Drop existing constraint on weekly_schedules if it exists
ALTER TABLE weekly_schedules 
DROP CONSTRAINT IF EXISTS weekly_schedules_shift_type_check;

-- Add new constraint that accepts both old and new shift type names
ALTER TABLE weekly_schedules
ADD CONSTRAINT weekly_schedules_shift_type_check 
CHECK (shift_type IN (
  'frueh', 'mittel', 'spaet', 
  'Frühschicht', 'Mittelschicht', 'Spätschicht',
  'teilzeit', 'teilzeit_4h', 'teilzeit_6h',
  'manuell', 'nacht', 'wochenende', 'bereitschaft'
));

-- Update shift_overrides constraint if it exists
ALTER TABLE shift_overrides 
DROP CONSTRAINT IF EXISTS shift_overrides_shift_type_check;

ALTER TABLE shift_overrides
ADD CONSTRAINT shift_overrides_shift_type_check 
CHECK (shift_type IN (
  'frueh', 'mittel', 'spaet',
  'Frühschicht', 'Mittelschicht', 'Spätschicht', 
  'teilzeit', 'teilzeit_4h', 'teilzeit_6h',
  'manuell', 'nacht', 'wochenende', 'bereitschaft'
));

-- Update work_plans constraint if it exists
-- (work_plans may not have this field, but checking for safety)

-- Optional: Update existing data to use new naming (commented out for safety)
-- UPDATE weekly_schedules SET shift_type = 'Frühschicht' WHERE shift_type = 'frueh';
-- UPDATE weekly_schedules SET shift_type = 'Mittelschicht' WHERE shift_type = 'mittel';
-- UPDATE weekly_schedules SET shift_type = 'Spätschicht' WHERE shift_type = 'spaet';

-- UPDATE shift_overrides SET shift_type = 'Frühschicht' WHERE shift_type = 'frueh';
-- UPDATE shift_overrides SET shift_type = 'Mittelschicht' WHERE shift_type = 'mittel';
-- UPDATE shift_overrides SET shift_type = 'Spätschicht' WHERE shift_type = 'spaet';