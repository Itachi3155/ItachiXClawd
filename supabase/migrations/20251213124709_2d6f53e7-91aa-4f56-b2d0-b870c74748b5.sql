-- Erweitere die shift_type Constraint um die fehlenden Werte
ALTER TABLE weekly_schedules 
DROP CONSTRAINT IF EXISTS weekly_schedules_shift_type_check;

ALTER TABLE weekly_schedules
ADD CONSTRAINT weekly_schedules_shift_type_check 
CHECK (shift_type = ANY (ARRAY[
  'frueh'::text, 'mittel'::text, 'spaet'::text, 
  'Frühschicht'::text, 'Mittelschicht'::text, 'Spätschicht'::text, 
  'teilzeit'::text, 'teilzeit_4h'::text, 'teilzeit_6h'::text, 
  'manuell'::text, 'nacht'::text, 
  'wochenende'::text, 'wochenende_frueh'::text, 'wochenende_spaet'::text,
  'bereitschaft'::text, 'Frei'::text
]));