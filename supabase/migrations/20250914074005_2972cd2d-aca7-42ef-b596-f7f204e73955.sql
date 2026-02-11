-- Add DELETE policy for HR users on the users table
CREATE POLICY "HR can delete all users" 
ON public.users 
FOR DELETE 
USING (is_hr());