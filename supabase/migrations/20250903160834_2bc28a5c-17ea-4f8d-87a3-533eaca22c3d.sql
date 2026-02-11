-- Add hr_feedback column to vacations table to store HR comments
ALTER TABLE public.vacations 
ADD COLUMN hr_feedback text;

-- Create a function to automatically update vacation balance when request is approved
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
$$ LANGUAGE plpgsql;

-- Create trigger to automatically update vacation balance
CREATE TRIGGER vacation_approval_trigger
AFTER UPDATE ON public.vacations
FOR EACH ROW
EXECUTE FUNCTION update_vacation_balance();