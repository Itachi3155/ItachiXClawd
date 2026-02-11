-- Step 1: Delete from dependent tables first for duplicate users
DELETE FROM public.working_hours WHERE agent_id IN (
  'aa3b7ff3-0f7b-47cc-b3c7-8c23d6fa3bc0',
  '8c0474c5-a3d0-4fdc-b3f3-3c85dbf89cc1',
  '121ed811-38fd-4986-9903-9dae08345b5a',
  '421bcad6-7e92-41a8-8563-dfc29335e54e',
  '0ee1defc-c16b-47d2-8705-121f2c3f2d55',
  'bd61ae86-745c-4bff-b2af-d50e50d1bfd7',
  '8619f140-5e5e-4437-9473-25edb853b9a6',
  'e22c6e35-713d-42f0-9e0d-517e1632c021',
  '844271b9-280c-47d6-ac8c-17fb99c9cd24',
  '8c32cba8-6ea7-447a-b945-84a8bd82caea',
  'e9c32d6c-018b-4534-8ae1-df81c7c2b7a5',
  '3817f052-851a-4186-8c78-9df888ef99f1',
  '3bbc87b3-5ee2-4c51-b773-f5ed65a6e099',
  'c1cf23ff-ed83-4a0e-a5f7-730acaa3e187',
  'ce64e19b-55a2-4892-a658-686c2cffc03f',
  '5104ef3b-ac92-4ac2-bb5b-d411217c07cd',
  'b817c307-c9d0-4b2c-9d59-6f5c4faa20a2',
  'c2cba7af-851d-4863-b314-3be5606f813c',
  '90cb5b78-6f1a-47e5-9b4c-b4ea1736a956',
  '52eac6f9-f79b-455b-b33b-1dfa5d18f2f1',
  'bea71d4c-74be-4b1a-b81a-b3fce7a4eb90'
);

-- Step 2: Delete duplicate users
DELETE FROM public.users WHERE id IN (
  'aa3b7ff3-0f7b-47cc-b3c7-8c23d6fa3bc0',
  '8c0474c5-a3d0-4fdc-b3f3-3c85dbf89cc1',
  '121ed811-38fd-4986-9903-9dae08345b5a',
  '421bcad6-7e92-41a8-8563-dfc29335e54e',
  '0ee1defc-c16b-47d2-8705-121f2c3f2d55',
  'bd61ae86-745c-4bff-b2af-d50e50d1bfd7',
  '8619f140-5e5e-4437-9473-25edb853b9a6',
  'e22c6e35-713d-42f0-9e0d-517e1632c021',
  '844271b9-280c-47d6-ac8c-17fb99c9cd24',
  '8c32cba8-6ea7-447a-b945-84a8bd82caea',
  'e9c32d6c-018b-4534-8ae1-df81c7c2b7a5',
  '3817f052-851a-4186-8c78-9df888ef99f1',
  '3bbc87b3-5ee2-4c51-b773-f5ed65a6e099',
  'c1cf23ff-ed83-4a0e-a5f7-730acaa3e187',
  'ce64e19b-55a2-4892-a658-686c2cffc03f',
  '5104ef3b-ac92-4ac2-bb5b-d411217c07cd',
  'b817c307-c9d0-4b2c-9d59-6f5c4faa20a2',
  'c2cba7af-851d-4863-b314-3be5606f813c',
  '90cb5b78-6f1a-47e5-9b4c-b4ea1736a956',
  '52eac6f9-f79b-455b-b33b-1dfa5d18f2f1',
  'bea71d4c-74be-4b1a-b81a-b3fce7a4eb90'
);

-- Step 3: Add remaining users (created today) to project "Freenet und Klarmobil"
INSERT INTO public.project_agents (project_id, agent_id)
SELECT 
  'b0ad8892-bd7f-4d27-93a7-1c6fa09abcff',
  u.id
FROM public.users u
WHERE u.created_at >= '2026-01-26'
  AND u.role = 'AGENT'
  AND NOT EXISTS (
    SELECT 1 FROM public.project_agents pa 
    WHERE pa.agent_id = u.id 
    AND pa.project_id = 'b0ad8892-bd7f-4d27-93a7-1c6fa09abcff'
  )
ON CONFLICT DO NOTHING;