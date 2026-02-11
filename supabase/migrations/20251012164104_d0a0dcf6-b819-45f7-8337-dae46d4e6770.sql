-- =====================================================
-- Part 4: Create Weekly Schedules for October 2025
-- =====================================================

DO $$
DECLARE
  project_id UUID := '26eb374e-7457-403a-a1f4-7c158f0087aa';
  teamleader_id UUID;
  agent_rec RECORD;
BEGIN
  -- Get one teamleader
  SELECT id INTO teamleader_id FROM public.users WHERE email = 'granit.mehmeti@fline.de';

  -- Create weekly schedules for all agents (Week 1: Sep 29 - Oct 5)
  FOR agent_rec IN 
    SELECT id, email FROM public.users 
    WHERE email IN (
      'jeton.berisha@fline.de', 'leonora.tasholli@fline.de', 'besa.tmava@fline.de',
      'ledijon.berisha@fline.de', 'behar.jahiri@fline.de', 'agron.feka@fline.de',
      'valon.bytyqi@fline.de', 'clirim.elezi@fline.de', 'valon.zejnullahu@fline.de',
      'edon.ademi@fline.de', 'sami.mehmeti@fline.de', 'gentian.zeneli@fline.de',
      'agnesa.berisha@fline.de', 'kenan.spahiu@fline.de', 'muhamet.arifi@fline.de',
      'agon.bytyqi@fline.de', 'bashkim.heta@fline.de', 'endrit.heta@fline.de',
      'valentin.benner@fline.de'
    )
  LOOP
    -- Week 1 (Sep 29 - Oct 5)
    INSERT INTO public.weekly_schedules (
      agent_id, week_start, shift_type, shift_start, shift_end, 
      break_start, break_end, day_off, work_days, created_by
    )
    VALUES (
      agent_rec.id,
      '2025-09-29'::date,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'ledijon.berisha@fline.de', 'valon.bytyqi@fline.de', 'edon.ademi@fline.de', 'agnesa.berisha@fline.de', 'agon.bytyqi@fline.de') THEN 'frueh'
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'behar.jahiri@fline.de', 'clirim.elezi@fline.de', 'sami.mehmeti@fline.de', 'kenan.spahiu@fline.de', 'bashkim.heta@fline.de') THEN 'mittel'
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'agron.feka@fline.de', 'valon.zejnullahu@fline.de', 'gentian.zeneli@fline.de', 'muhamet.arifi@fline.de', 'endrit.heta@fline.de') THEN 'spaet'
        ELSE 'teilzeit'
      END,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'ledijon.berisha@fline.de', 'valon.bytyqi@fline.de', 'edon.ademi@fline.de', 'agnesa.berisha@fline.de', 'agon.bytyqi@fline.de') THEN '08:00'::time
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'behar.jahiri@fline.de', 'clirim.elezi@fline.de', 'sami.mehmeti@fline.de', 'kenan.spahiu@fline.de', 'bashkim.heta@fline.de') THEN '09:30'::time
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'agron.feka@fline.de', 'valon.zejnullahu@fline.de', 'gentian.zeneli@fline.de', 'muhamet.arifi@fline.de', 'endrit.heta@fline.de') THEN '11:30'::time
        ELSE '10:00'::time
      END,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'ledijon.berisha@fline.de', 'valon.bytyqi@fline.de', 'edon.ademi@fline.de', 'agnesa.berisha@fline.de', 'agon.bytyqi@fline.de') THEN '16:30'::time
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'behar.jahiri@fline.de', 'clirim.elezi@fline.de', 'sami.mehmeti@fline.de', 'kenan.spahiu@fline.de', 'bashkim.heta@fline.de') THEN '18:00'::time
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'agron.feka@fline.de', 'valon.zejnullahu@fline.de', 'gentian.zeneli@fline.de', 'muhamet.arifi@fline.de', 'endrit.heta@fline.de') THEN '20:00'::time
        ELSE '16:00'::time
      END,
      '12:00'::time,
      '12:30'::time,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'agron.feka@fline.de') THEN 0
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'valon.bytyqi@fline.de') THEN 1
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'clirim.elezi@fline.de') THEN 2
        ELSE 6
      END,
      ARRAY[1,2,3,4,5,6],
      teamleader_id
    )
    ON CONFLICT DO NOTHING;

    -- Week 2 (Oct 6 - Oct 12)
    INSERT INTO public.weekly_schedules (
      agent_id, week_start, shift_type, shift_start, shift_end,
      break_start, break_end, day_off, work_days, created_by
    )
    VALUES (
      agent_rec.id,
      '2025-10-06'::date,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'ledijon.berisha@fline.de', 'valon.bytyqi@fline.de', 'edon.ademi@fline.de', 'agnesa.berisha@fline.de', 'agon.bytyqi@fline.de') THEN 'frueh'
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'behar.jahiri@fline.de', 'clirim.elezi@fline.de', 'sami.mehmeti@fline.de', 'kenan.spahiu@fline.de', 'bashkim.heta@fline.de') THEN 'mittel'
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'agron.feka@fline.de', 'valon.zejnullahu@fline.de', 'gentian.zeneli@fline.de', 'muhamet.arifi@fline.de', 'endrit.heta@fline.de') THEN 'spaet'
        ELSE 'teilzeit'
      END,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'ledijon.berisha@fline.de', 'valon.bytyqi@fline.de', 'edon.ademi@fline.de', 'agnesa.berisha@fline.de', 'agon.bytyqi@fline.de') THEN '08:00'::time
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'behar.jahiri@fline.de', 'clirim.elezi@fline.de', 'sami.mehmeti@fline.de', 'kenan.spahiu@fline.de', 'bashkim.heta@fline.de') THEN '09:30'::time
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'agron.feka@fline.de', 'valon.zejnullahu@fline.de', 'gentian.zeneli@fline.de', 'muhamet.arifi@fline.de', 'endrit.heta@fline.de') THEN '11:30'::time
        ELSE '10:00'::time
      END,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'ledijon.berisha@fline.de', 'valon.bytyqi@fline.de', 'edon.ademi@fline.de', 'agnesa.berisha@fline.de', 'agon.bytyqi@fline.de') THEN '16:30'::time
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'behar.jahiri@fline.de', 'clirim.elezi@fline.de', 'sami.mehmeti@fline.de', 'kenan.spahiu@fline.de', 'bashkim.heta@fline.de') THEN '18:00'::time
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'agron.feka@fline.de', 'valon.zejnullahu@fline.de', 'gentian.zeneli@fline.de', 'muhamet.arifi@fline.de', 'endrit.heta@fline.de') THEN '20:00'::time
        ELSE '16:00'::time
      END,
      '12:00'::time,
      '12:30'::time,
      CASE 
        WHEN agent_rec.email IN ('jeton.berisha@fline.de', 'agron.feka@fline.de') THEN 0
        WHEN agent_rec.email IN ('leonora.tasholli@fline.de', 'valon.bytyqi@fline.de') THEN 1
        WHEN agent_rec.email IN ('besa.tmava@fline.de', 'clirim.elezi@fline.de') THEN 2
        ELSE 6
      END,
      ARRAY[1,2,3,4,5,6],
      teamleader_id
    )
    ON CONFLICT DO NOTHING;
  END LOOP;

  RAISE NOTICE 'Weekly schedules created';
END $$;