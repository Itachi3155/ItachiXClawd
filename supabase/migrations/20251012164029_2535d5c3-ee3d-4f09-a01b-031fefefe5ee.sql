-- =====================================================
-- FIX: Create public.users entries for existing auth.users
-- =====================================================

DO $$
DECLARE
  project_id UUID := '26eb374e-7457-403a-a1f4-7c158f0087aa';
  auth_user RECORD;
  new_user_id UUID;
  teamleader1_id UUID;
  teamleader2_id UUID;
BEGIN
  -- Create public.users for all auth.users that match our test users
  FOR auth_user IN 
    SELECT id, email, raw_user_meta_data
    FROM auth.users
    WHERE email IN (
      'granit.mehmeti@fline.de', 'orgesa.vesseli@fline.de',
      'jeton.berisha@fline.de', 'leonora.tasholli@fline.de', 'besa.tmava@fline.de',
      'ledijon.berisha@fline.de', 'behar.jahiri@fline.de', 'agron.feka@fline.de',
      'valon.bytyqi@fline.de', 'clirim.elezi@fline.de', 'valon.zejnullahu@fline.de',
      'edon.ademi@fline.de', 'sami.mehmeti@fline.de', 'gentian.zeneli@fline.de',
      'agnesa.berisha@fline.de', 'kenan.spahiu@fline.de', 'muhamet.arifi@fline.de',
      'agon.bytyqi@fline.de', 'bashkim.heta@fline.de', 'endrit.heta@fline.de',
      'valentin.benner@fline.de'
    )
  LOOP
    -- Insert into public.users if not exists
    INSERT INTO public.users (
      auth_user_id, 
      name, 
      email, 
      role, 
      employment_start_date
    )
    VALUES (
      auth_user.id,
      auth_user.raw_user_meta_data->>'name',
      auth_user.email,
      (auth_user.raw_user_meta_data->>'role')::user_role,
      '2025-01-01'
    )
    ON CONFLICT (email) DO UPDATE
    SET auth_user_id = EXCLUDED.auth_user_id
    RETURNING id INTO new_user_id;

    RAISE NOTICE 'Created/Updated user: % (ID: %)', auth_user.email, new_user_id;
  END LOOP;

  -- Get teamleader IDs
  SELECT id INTO teamleader1_id FROM public.users WHERE email = 'granit.mehmeti@fline.de';
  SELECT id INTO teamleader2_id FROM public.users WHERE email = 'orgesa.vesseli@fline.de';

  -- Assign teamleaders to project
  IF teamleader1_id IS NOT NULL THEN
    INSERT INTO public.project_teamleaders (project_id, teamleader_id)
    VALUES (project_id, teamleader1_id)
    ON CONFLICT DO NOTHING;
  END IF;

  IF teamleader2_id IS NOT NULL THEN
    INSERT INTO public.project_teamleaders (project_id, teamleader_id)
    VALUES (project_id, teamleader2_id)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Assign all agents to project
  INSERT INTO public.project_agents (project_id, agent_id)
  SELECT project_id, u.id
  FROM public.users u
  WHERE u.email IN (
    'jeton.berisha@fline.de', 'leonora.tasholli@fline.de', 'besa.tmava@fline.de',
    'ledijon.berisha@fline.de', 'behar.jahiri@fline.de', 'agron.feka@fline.de',
    'valon.bytyqi@fline.de', 'clirim.elezi@fline.de', 'valon.zejnullahu@fline.de',
    'edon.ademi@fline.de', 'sami.mehmeti@fline.de', 'gentian.zeneli@fline.de',
    'agnesa.berisha@fline.de', 'kenan.spahiu@fline.de', 'muhamet.arifi@fline.de',
    'agon.bytyqi@fline.de', 'bashkim.heta@fline.de', 'endrit.heta@fline.de',
    'valentin.benner@fline.de'
  )
  AND u.role = 'AGENT'
  ON CONFLICT DO NOTHING;

  RAISE NOTICE 'Users synced and assigned to project';
END $$;