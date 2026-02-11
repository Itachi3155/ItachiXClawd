/*
  ============================================================================
  MIGRATION 13: RLS POLICIES - WORK & TIME TRACKING
  ============================================================================
  
  Row Level Security Policies für:
  - work_sessions
  - work_plans
  - work_corrections
  - sick_days
  - auto_logout_warnings
*/

-- ============================================================================
-- WORK_SESSIONS TABLE POLICIES
-- ============================================================================

CREATE POLICY "Agents can view their own work sessions"
  ON public.work_sessions FOR SELECT
  USING (
    agent_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

CREATE POLICY "Agents can manage their own work sessions"
  ON public.work_sessions FOR ALL
  USING (
    agent_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

CREATE POLICY "HR can view all work sessions"
  ON public.work_sessions FOR ALL
  USING (is_hr());

CREATE POLICY "Teamleaders can view their project agents' sessions"
  ON public.work_sessions FOR SELECT
  USING (
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      JOIN users u ON pt.teamleader_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "WMF can view work sessions for scheduled agents"
  ON public.work_sessions FOR SELECT
  USING (
    agent_id IN (
      SELECT DISTINCT ws.agent_id
      FROM weekly_schedules ws
      JOIN project_agents pa ON ws.agent_id = pa.agent_id
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
    OR agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "WMF can update work sessions for their projects"
  ON public.work_sessions FOR UPDATE
  USING (
    project_id IN (
      SELECT pw.project_id
      FROM project_wmf pw
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    project_id IN (
      SELECT pw.project_id
      FROM project_wmf pw
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- WORK_PLANS TABLE POLICIES
-- ============================================================================

CREATE POLICY "Agents can view their own work plans"
  ON public.work_plans FOR SELECT
  USING (
    agent_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

CREATE POLICY "HR can manage all work plans"
  ON public.work_plans FOR ALL
  USING (is_hr());

CREATE POLICY "Teamleaders can manage their project agents' work plans"
  ON public.work_plans FOR ALL
  USING (
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      JOIN users u ON pt.teamleader_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- WORK_CORRECTIONS TABLE POLICIES
-- ============================================================================

CREATE POLICY "System can insert corrections"
  ON public.work_corrections FOR INSERT
  WITH CHECK (TRUE);

CREATE POLICY "HR can view all work corrections"
  ON public.work_corrections FOR SELECT
  USING (is_hr());

CREATE POLICY "Teamleaders can view corrections for their projects"
  ON public.work_corrections FOR SELECT
  USING (
    teamleader_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

CREATE POLICY "WMF can view work corrections for their projects"
  ON public.work_corrections FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM work_sessions ws
      JOIN project_wmf pw ON ws.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE ws.id = work_corrections.session_id
      AND u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "WMF can create work corrections"
  ON public.work_corrections FOR INSERT
  WITH CHECK (
    teamleader_id IN (
      SELECT u.id
      FROM users u
      WHERE u.auth_user_id = auth.uid()
      AND u.role = 'WMF'
    )
  );

-- ============================================================================
-- SICK_DAYS TABLE POLICIES
-- ============================================================================

CREATE POLICY "Agents can view their own sick days"
  ON public.sick_days FOR SELECT
  USING (
    agent_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

CREATE POLICY "HR can manage all sick days"
  ON public.sick_days FOR ALL
  USING (is_hr());

CREATE POLICY "Teamleaders can manage sick days for their agents"
  ON public.sick_days FOR ALL
  USING (
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      JOIN users u ON pt.teamleader_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "WMF can view and manage sick days for their projects"
  ON public.sick_days FOR ALL
  USING (
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- AUTO_LOGOUT_WARNINGS TABLE POLICIES
-- ============================================================================

CREATE POLICY "HR can view all warnings"
  ON public.auto_logout_warnings FOR SELECT
  USING (is_hr());

CREATE POLICY "Teamleader can view warnings for their agents"
  ON public.auto_logout_warnings FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM work_sessions ws
      JOIN project_agents pa ON ws.agent_id = pa.agent_id
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      JOIN users u ON pt.teamleader_id = u.id
      WHERE ws.id = auto_logout_warnings.session_id
      AND u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "WMF can view warnings for their projects"
  ON public.auto_logout_warnings FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM work_sessions ws
      JOIN project_wmf pw ON ws.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE ws.id = auto_logout_warnings.session_id
      AND u.auth_user_id = auth.uid()
    )
  );