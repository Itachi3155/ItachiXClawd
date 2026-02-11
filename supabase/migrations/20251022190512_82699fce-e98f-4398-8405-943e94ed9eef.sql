-- Phase 1: Normalize weekend shift types in shift_overrides
UPDATE shift_overrides 
SET shift_type = 'Wochenende_Früh' 
WHERE shift_type = 'Frühschicht Samstag';

UPDATE shift_overrides 
SET shift_type = 'Wochenende_Spät' 
WHERE shift_type = 'Spätschicht Samstag';

-- Normalize weekend shift types in weekly_schedules
UPDATE weekly_schedules 
SET shift_type = 'Wochenende_Früh' 
WHERE shift_type = 'Frühschicht Samstag';

UPDATE weekly_schedules 
SET shift_type = 'Wochenende_Spät' 
WHERE shift_type = 'Spätschicht Samstag';

-- Normalize part-time shift types (lowercase to proper case)
UPDATE weekly_schedules 
SET shift_type = 'Teilzeit_6h' 
WHERE shift_type = 'teilzeit_6h';

UPDATE weekly_schedules 
SET shift_type = 'Teilzeit_4h' 
WHERE shift_type = 'teilzeit_4h';

UPDATE shift_overrides 
SET shift_type = 'Teilzeit_6h' 
WHERE shift_type = 'teilzeit_6h';

UPDATE shift_overrides 
SET shift_type = 'Teilzeit_4h' 
WHERE shift_type = 'teilzeit_4h';