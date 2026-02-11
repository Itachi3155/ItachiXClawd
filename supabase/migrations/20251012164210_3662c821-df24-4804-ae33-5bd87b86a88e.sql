-- =====================================================
-- CLEANUP: Remove incomplete test user data
-- =====================================================

-- Delete auth.users entries for our test users that don't have public.users entries
DELETE FROM auth.users 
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
AND id NOT IN (SELECT auth_user_id FROM public.users);