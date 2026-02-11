/*
  ============================================================================
  MIGRATION 12: RLS POLICIES - CORE TABLES
  ============================================================================
  
  Row Level Security Policies für:
  - users
  - projects
  - project_agents
  - project_teamleaders
  - project_wmf
  - working_hours
*/

-- ============================================================================
-- USERS TABLE POLICIES
-- ============================================================================

CREATE POLICY "Users can view their own profile"
  ON public.users FOR SELECT
  USING (auth_user_id = auth.uid());

CREATE POLICY "Users can update their own profile"
  ON public.users FOR UPDATE
  USING (auth_user_id = auth.uid());

CREATE POLICY "HR can view all users"
  ON public.users FOR SELECT
  USING (is_hr());

CREATE POLICY "HR can insert users"
  ON public.users FOR INSERT
  WITH CHECK (is_hr());

CREATE POLICY "HR can update all users"
  ON public.users FOR UPDATE
  USING (is_hr());

CREATE POLICY "HR can delete all users"
  ON public.users FOR DELETE
  USING (is_hr());

CREATE POLICY "Teamleaders can view their agents' user data"
  ON public.users FOR SELECT
  USING (is_agent_in_teamleader_projects(id));

CREATE POLICY "WMF can view agents in their assigned projects"
  ON public.users FOR SELECT
  USING (is_agent_in_wmf_projects(id));

-- ============================================================================
-- PROJECTS TABLE POLICIES
-- ============================================================================

CREATE POLICY "HR can manage all projects"
  ON public.projects FOR ALL
  USING (is_hr());

CREATE POLICY "Teamleaders can view their projects"
  ON public.projects FOR SELECT
  USING (
    id IN (
      SELECT pt.project_id 
      FROM project_teamleaders pt
      JOIN users u ON pt.teamleader_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "WMF can view their assigned projects"
  ON public.projects FOR SELECT
  USING (
    id IN (
      SELECT pw.project_id
      FROM project_wmf pw
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "Agents can view their projects"
  ON public.projects FOR SELECT
  USING (
    id IN (
      SELECT pa.project_id
      FROM project_agents pa
      JOIN users u ON pa.agent_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- PROJECT_AGENTS TABLE POLICIES
-- ============================================================================

CREATE POLICY "HR can manage project agents"
  ON public.project_agents FOR ALL
  USING (is_hr());

CREATE POLICY "Teamleaders can manage their project agents"
  ON public.project_agents FOR ALL
  USING (is_teamleader_for_project(project_id));

CREATE POLICY "Teamleaders can view their project agents"
  ON public.project_agents FOR SELECT
  USING (is_teamleader_for_project(project_id));

CREATE POLICY "WMF can view agents in their assigned projects"
  ON public.project_agents FOR SELECT
  USING (
    project_id IN (
      SELECT pw.project_id
      FROM project_wmf pw
      JOIN users u ON pw.wmf_id = u.id
      WHERE u.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "Agents can view their assignments"
  ON public.project_agents FOR SELECT
  USING (
    agent_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- PROJECT_TEAMLEADERS TABLE POLICIES
-- ============================================================================

CREATE POLICY "HR can manage project teamleaders"
  ON public.project_teamleaders FOR ALL
  USING (is_hr());

CREATE POLICY "Teamleaders can view their assignments"
  ON public.project_teamleaders FOR SELECT
  USING (
    teamleader_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- PROJECT_WMF TABLE POLICIES
-- ============================================================================

CREATE POLICY "HR can manage project WMF assignments"
  ON public.project_wmf FOR ALL
  USING (is_hr());

CREATE POLICY "WMF can view their project assignments"
  ON public.project_wmf FOR SELECT
  USING (
    wmf_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

-- ============================================================================
-- WORKING_HOURS TABLE POLICIES
-- ============================================================================

CREATE POLICY "HR can manage all working hours"
  ON public.working_hours FOR ALL
  USING (is_hr());

CREATE POLICY "Agents can view their own working hours"
  ON public.working_hours FOR SELECT
  USING (
    agent_id IN (
      SELECT id FROM users WHERE auth_user_id = auth.uid()
    )
  );

CREATE POLICY "Teamleaders can view their agents' working hours"
  ON public.working_hours FOR SELECT
  USING (is_agent_in_teamleader_projects(agent_id));

CREATE POLICY "Teamleaders can update their agents' working hours"
  ON public.working_hours FOR UPDATE
  USING (is_agent_in_teamleader_projects(agent_id));

CREATE POLICY "WMF can view working hours for their project agents"
  ON public.working_hours FOR SELECT
  USING (is_agent_in_wmf_projects(agent_id));