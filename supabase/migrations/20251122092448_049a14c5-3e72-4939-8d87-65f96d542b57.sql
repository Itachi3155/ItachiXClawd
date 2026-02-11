-- Enable Realtime Replication für weekly_schedules
ALTER TABLE weekly_schedules REPLICA IDENTITY FULL;

-- Füge Tabelle zur Realtime Publication hinzu
ALTER PUBLICATION supabase_realtime ADD TABLE weekly_schedules;