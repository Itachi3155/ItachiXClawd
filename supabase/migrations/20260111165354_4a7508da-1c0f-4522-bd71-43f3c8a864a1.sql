-- ============================================================================
-- SICHERHEITS-FIX: RLS Policies auf authenticated-Rolle beschränken
-- Problem: Policies erlauben 'public' (inkl. anon) statt nur 'authenticated'
-- ============================================================================

-- ============================================================================
-- USERS TABLE POLICIES - Neu erstellen mit TO authenticated
-- ============================================================================

DROP POLICY IF EXISTS "Users can view their own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.users;
DROP POLICY IF EXISTS "HR can view all users" ON public.users;
DROP POLICY IF EXISTS "HR can insert users" ON public.users;
DROP POLICY IF EXISTS "HR can update all users" ON public.users;
DROP POLICY IF EXISTS "HR can delete all users" ON public.users;
DROP POLICY IF EXISTS "Teamleaders can view their agents' user data" ON public.users;
DROP POLICY IF EXISTS "WMF can view agents in their assigned projects" ON public.users;

-- Users eigene Daten
CREATE POLICY "Users can view their own profile"
  ON public.users FOR SELECT
  TO authenticated
  USING (auth_user_id = auth.uid());

CREATE POLICY "Users can update their own profile"
  ON public.users FOR UPDATE
  TO authenticated
  USING (auth_user_id = auth.uid());

-- HR Policies
CREATE POLICY "HR can view all users"
  ON public.users FOR SELECT
  TO authenticated
  USING (is_hr());

CREATE POLICY "HR can insert users"
  ON public.users FOR INSERT
  TO authenticated
  WITH CHECK (is_hr());

CREATE POLICY "HR can update all users"
  ON public.users FOR UPDATE
  TO authenticated
  USING (is_hr());

CREATE POLICY "HR can delete all users"
  ON public.users FOR DELETE
  TO authenticated
  USING (is_hr());

-- Teamleader Policies
CREATE POLICY "Teamleaders can view their agents user data"
  ON public.users FOR SELECT
  TO authenticated
  USING (is_agent_in_teamleader_projects(id));

-- WMF Policies
CREATE POLICY "WMF can view agents in their assigned projects"
  ON public.users FOR SELECT
  TO authenticated
  USING (is_agent_in_wmf_projects(id));

-- ============================================================================
-- WORK_SESSIONS TABLE POLICIES - Neu erstellen mit TO authenticated
-- ============================================================================

DROP POLICY IF EXISTS "Agents can manage their own work sessions" ON public.work_sessions;
DROP POLICY IF EXISTS "Agents can view their own work sessions" ON public.work_sessions;
DROP POLICY IF EXISTS "HR can view all work sessions" ON public.work_sessions;
DROP POLICY IF EXISTS "Teamleaders can view their project agents' sessions" ON public.work_sessions;
DROP POLICY IF EXISTS "WMF can update work sessions for their projects" ON public.work_sessions;
DROP POLICY IF EXISTS "WMF can view work sessions for scheduled agents" ON public.work_sessions;

-- Agents eigene Sessions
CREATE POLICY "Agents can manage their own work sessions"
  ON public.work_sessions FOR ALL
  TO authenticated
  USING (agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

CREATE POLICY "Agents can view their own work sessions"
  ON public.work_sessions FOR SELECT
  TO authenticated
  USING (agent_id IN (SELECT id FROM users WHERE auth_user_id = auth.uid()));

-- HR Policy
CREATE POLICY "HR can view all work sessions"
  ON public.work_sessions FOR ALL
  TO authenticated
  USING (is_hr());

-- Teamleader Policy
CREATE POLICY "Teamleaders can view their project agents sessions"
  ON public.work_sessions FOR SELECT
  TO authenticated
  USING (
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_teamleaders pt ON pa.project_id = pt.project_id
      JOIN users u ON pt.teamleader_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

-- WMF Policies
CREATE POLICY "WMF can update work sessions for their projects"
  ON public.work_sessions FOR UPDATE
  TO authenticated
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

CREATE POLICY "WMF can view work sessions for their project agents"
  ON public.work_sessions FOR SELECT
  TO authenticated
  USING (
    agent_id IN (
      SELECT pa.agent_id
      FROM project_agents pa
      JOIN project_wmf pw ON pa.project_id = pw.project_id
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );