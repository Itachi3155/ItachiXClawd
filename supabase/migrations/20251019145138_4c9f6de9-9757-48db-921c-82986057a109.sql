-- Update feedback table to support individual feedback per category
-- The categories JSONB field will now store:
-- {
--   name: string,
--   example: string,
--   score: 0|5|10,
--   weight: number (percentage),
--   feedback_positive: string (was gut war),
--   feedback_negative: string (was nicht gut war),
--   feedback_focus: string (worauf achten)
-- }

-- No structural changes needed to feedback table as categories is already JSONB
-- Just documenting the new structure

COMMENT ON COLUMN public.feedback.categories IS 'JSONB array with structure: [{name, example, score (0/5/10), weight (%), feedback_positive, feedback_negative, feedback_focus}]';