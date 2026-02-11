-- Add policy for HR to view all notifications
CREATE POLICY "HR can view all notifications"
ON public.notifications
FOR SELECT
USING (is_hr());