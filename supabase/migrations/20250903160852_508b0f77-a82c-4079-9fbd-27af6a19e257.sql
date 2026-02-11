-- Fix the function security issue by setting search_path
CREATE OR REPLACE FUNCTION update_vacation_balance()
RETURNS TRIGGER AS $$
BEGIN
  -- Only process if status changed to approved
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    -- Calculate vacation days used
    DECLARE
      days_used integer;
    BEGIN
      days_used := NEW.end_date - NEW.start_date + 1;
      
      -- Update remaining vacation days
      UPDATE working_hours 
      SET remaining_vacation_days = remaining_vacation_days - days_used,
          updated_at = now()
      WHERE agent_id = NEW.agent_id;
    END;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;