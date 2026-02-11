-- Assign WMF user to project for testing
INSERT INTO project_wmf (project_id, wmf_id)
SELECT 
  p.id,
  u.id
FROM projects p
CROSS JOIN users u
WHERE p.name = 'Freenet Klarmobil '
  AND u.email = 'arber1@fline.de'
  AND u.role = 'WMF'
ON CONFLICT DO NOTHING;