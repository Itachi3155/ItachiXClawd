-- Enable realtime for work_sessions table
ALTER PUBLICATION supabase_realtime ADD TABLE work_sessions;

-- Set replica identity to full for complete row data
ALTER TABLE work_sessions REPLICA IDENTITY FULL;