-- =============================================
-- Auto-Logout Database Trigger (Fallback)
-- =============================================
-- This trigger provides a fallback mechanism to automatically
-- close work sessions that exceed 12 hours, even if the cron job fails.
-- It runs on every UPDATE to work_sessions table.

-- Function: Check session duration and auto-close if needed
CREATE OR REPLACE FUNCTION check_session_duration()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  duration_hours NUMERIC;
  v_agent_name TEXT;
  v_teamleader_id UUID;
BEGIN
  -- Only check for active sessions (not already ended)
  IF NEW.end_time IS NULL AND NEW.start_time IS NOT NULL THEN
    -- Calculate duration in hours
    duration_hours := EXTRACT(EPOCH FROM (NOW() - NEW.start_time)) / 3600;
    
    -- Auto-logout after 12 hours
    IF duration_hours >= 12 THEN
      -- Set end time and status
      NEW.end_time := NOW();
      NEW.status := 'finished';
      
      -- Get agent info for notification
      SELECT name INTO v_agent_name
      FROM users
      WHERE id = NEW.agent_id;
      
      -- Get teamleader for notification
      SELECT pt.teamleader_id INTO v_teamleader_id
      FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      WHERE pa.agent_id = NEW.agent_id
      LIMIT 1;
      
      -- Log the auto-logout in warnings table
      INSERT INTO auto_logout_warnings (
        session_id,
        warning_type,
        warning_sent_at
      ) VALUES (
        NEW.id,
        'auto_logout_executed_by_trigger',
        NOW()
      );
      
      -- Notify agent
      INSERT INTO notifications (
        agent_id,
        type,
        title,
        message,
        created_by_name,
        created_by_role
      ) VALUES (
        NEW.agent_id,
        'system',
        'Automatisch ausgestempelt',
        'Du wurdest nach ' || ROUND(duration_hours, 1) || ' Stunden automatisch ausgestempelt (Database Trigger Fallback).',
        'System',
        'SYSTEM'
      );
      
      -- Notify teamleader if exists
      IF v_teamleader_id IS NOT NULL THEN
        INSERT INTO notifications (
          agent_id,
          type,
          title,
          message,
          created_by_name,
          created_by_role
        ) VALUES (
          v_teamleader_id,
          'warning',
          'Agent automatisch ausgestempelt',
          v_agent_name || ' wurde nach ' || ROUND(duration_hours, 1) || ' Stunden automatisch ausgestempelt (Database Trigger Fallback).',
          'System',
          'SYSTEM'
        );
      END IF;
      
      -- Log for debugging
      RAISE NOTICE 'AUTO-LOGOUT TRIGGER: Session % for agent % closed after % hours', 
        NEW.id, NEW.agent_id, ROUND(duration_hours, 1);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger that fires before every UPDATE
DROP TRIGGER IF EXISTS auto_logout_on_update ON work_sessions;
CREATE TRIGGER auto_logout_on_update
  BEFORE UPDATE ON work_sessions
  FOR EACH ROW
  EXECUTE FUNCTION check_session_duration();

-- Add comment
COMMENT ON FUNCTION check_session_duration IS 
  'Fallback mechanism: Automatically closes work sessions exceeding 12 hours. ' ||
  'This trigger provides redundancy in case the cron job fails. ' ||
  'Runs on every UPDATE to work_sessions table.';

COMMENT ON TRIGGER auto_logout_on_update ON work_sessions IS 
  'Automatically ends sessions exceeding 12 hours as a fallback to the cron job';
