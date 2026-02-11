-- Add sick leave and vacation rate columns to forecast_requirements
ALTER TABLE public.forecast_requirements 
ADD COLUMN IF NOT EXISTS sick_leave_rate NUMERIC DEFAULT 0 CHECK (sick_leave_rate >= 0 AND sick_leave_rate <= 100),
ADD COLUMN IF NOT EXISTS vacation_rate NUMERIC DEFAULT 0 CHECK (vacation_rate >= 0 AND vacation_rate <= 100);