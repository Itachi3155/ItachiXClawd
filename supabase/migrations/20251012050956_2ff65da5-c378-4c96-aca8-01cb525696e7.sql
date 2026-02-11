-- Assign WMF user 'arber1' to 'Freenet Klarmobil Sale' project
INSERT INTO public.project_wmf (project_id, wmf_id)
SELECT 
  p.id as project_id,
  u.id as wmf_id
FROM projects p
CROSS JOIN users u
WHERE p.name = 'Freenet Klarmobil Sale'
AND u.email = 'arber1@fline.de'
AND u.role = 'WMF'
ON CONFLICT (project_id, wmf_id) DO NOTHING;