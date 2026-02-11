-- Add foreign key relationships for work_sessions
-- This creates explicit relationships between work_sessions and users/projects
-- allowing Supabase to recognize the relationships in the schema cache

ALTER TABLE work_sessions
ADD CONSTRAINT work_sessions_agent_id_fkey 
FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE work_sessions
ADD CONSTRAINT work_sessions_project_id_fkey 
FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_work_sessions_agent_id ON work_sessions(agent_id);
CREATE INDEX IF NOT EXISTS idx_work_sessions_project_id ON work_sessions(project_id);

COMMENT ON CONSTRAINT work_sessions_agent_id_fkey ON work_sessions IS 
'Foreign key to users table for agent relationship';

COMMENT ON CONSTRAINT work_sessions_project_id_fkey ON work_sessions IS 
'Foreign key to projects table for project relationship';