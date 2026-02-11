-- Remove check constraint on shift_overrides to allow dynamic shift types
ALTER TABLE shift_overrides 
DROP CONSTRAINT IF EXISTS shift_overrides_shift_type_check;