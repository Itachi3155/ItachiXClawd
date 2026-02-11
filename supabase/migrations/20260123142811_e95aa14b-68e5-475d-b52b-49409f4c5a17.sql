-- Add ranking bonus configuration to project_salary_config
ALTER TABLE public.project_salary_config 
ADD COLUMN IF NOT EXISTS ranking_bonus_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS ranking_bonus_amounts JSONB DEFAULT '[150, 100, 50]'::jsonb;

-- Add ranking position to salary_entries
ALTER TABLE public.salary_entries 
ADD COLUMN IF NOT EXISTS ranking_position INTEGER CHECK (ranking_position IS NULL OR ranking_position BETWEEN 1 AND 3);

-- Add comment for documentation
COMMENT ON COLUMN public.project_salary_config.ranking_bonus_enabled IS 'Whether ranking bonuses for top 3 agents are enabled';
COMMENT ON COLUMN public.project_salary_config.ranking_bonus_amounts IS 'Array of bonus amounts for positions 1, 2, 3 (e.g. [150, 100, 50])';
COMMENT ON COLUMN public.salary_entries.ranking_position IS 'Ranking position (1, 2, or 3) if agent received a ranking bonus';