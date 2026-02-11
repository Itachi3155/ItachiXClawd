-- Normalisiere shift_type Werte in weekly_schedules
UPDATE weekly_schedules 
SET shift_type = CASE 
  WHEN shift_type ILIKE '%früh%' OR shift_type ILIKE '%frueh%' THEN 'frueh'
  WHEN shift_type ILIKE '%mittel%' THEN 'mittel'
  WHEN shift_type ILIKE '%spät%' OR shift_type ILIKE '%spaet%' THEN 'spaet'
  WHEN shift_type ILIKE '%teilzeit%4%' THEN 'teilzeit_4h'
  WHEN shift_type ILIKE '%teilzeit%6%' THEN 'teilzeit_6h'
  WHEN shift_type ILIKE '%teilzeit%' THEN 'teilzeit'
  WHEN shift_type ILIKE '%nacht%' THEN 'nacht'
  WHEN shift_type ILIKE '%wochenende%' OR shift_type ILIKE '%samstag%' THEN 'wochenende'
  ELSE shift_type
END
WHERE shift_type NOT IN ('frueh', 'mittel', 'spaet', 'teilzeit', 'teilzeit_4h', 'teilzeit_6h', 'nacht', 'wochenende');

-- Normalisiere shift_type Werte in shift_overrides
UPDATE shift_overrides 
SET shift_type = CASE 
  WHEN shift_type ILIKE '%früh%' OR shift_type ILIKE '%frueh%' THEN 'frueh'
  WHEN shift_type ILIKE '%mittel%' THEN 'mittel'
  WHEN shift_type ILIKE '%spät%' OR shift_type ILIKE '%spaet%' THEN 'spaet'
  WHEN shift_type ILIKE '%teilzeit%4%' THEN 'teilzeit_4h'
  WHEN shift_type ILIKE '%teilzeit%6%' THEN 'teilzeit_6h'
  WHEN shift_type ILIKE '%teilzeit%' THEN 'teilzeit'
  WHEN shift_type ILIKE '%nacht%' THEN 'nacht'
  WHEN shift_type ILIKE '%wochenende%' OR shift_type ILIKE '%samstag%' THEN 'wochenende'
  ELSE shift_type
END
WHERE shift_type NOT IN ('frueh', 'mittel', 'spaet', 'teilzeit', 'teilzeit_4h', 'teilzeit_6h', 'nacht', 'wochenende');