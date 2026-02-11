-- Add archived column to feedback table
ALTER TABLE public.feedback 
ADD COLUMN archived BOOLEAN NOT NULL DEFAULT false;

-- Add index for better performance when filtering archived feedback
CREATE INDEX idx_feedback_archived ON public.feedback (agent_id, archived);

-- Update RLS policies to include archived feedback access
-- Agents can archive their own feedback
CREATE POLICY "Agents can archive their own feedback"
ON public.feedback
FOR UPDATE
USING (agent_id IN (
  SELECT users.id FROM users WHERE users.auth_user_id = auth.uid()
))
WITH CHECK (agent_id IN (
  SELECT users.id FROM users WHERE users.auth_user_id = auth.uid()
));