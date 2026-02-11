-- Delete from dependent tables first
DELETE FROM public.working_hours WHERE agent_id IN (
  '912bcc0b-d21f-479b-9a22-10a44592d792',
  'bf378a2e-c330-44eb-91bc-a62c0dd2f7fc',
  'fbdaf707-7868-4125-bdf7-defcfec70d80',
  '7d915e01-f490-4a0a-b33d-4ce0e0fca7ca',
  'aaec808a-b6e5-42ca-a1b1-9b49927a02b6',
  'adc61ea7-aa8d-4be4-a0b8-9f992ef7cd4e',
  '511ed6df-d992-473c-ba7d-e2474eeb535e',
  'cbd4b1e4-95ed-4175-a83b-6475afae43cd',
  'eda9e420-3962-4153-88ee-b8992f3d1e4f',
  '4bafe300-33e8-4ae1-bf02-1bcd143b2a4e',
  '09732c36-8b23-4634-941b-458efb5bf7db',
  '5d2907b0-55e9-4995-9041-ec7fb78e6aaa',
  'f7fba027-cf66-4e53-8ab3-836afc3af208',
  'f33fd57a-cfd7-4f63-b981-8dbaf70fc57b'
);

-- Delete from project_agents
DELETE FROM public.project_agents WHERE agent_id IN (
  '912bcc0b-d21f-479b-9a22-10a44592d792',
  'bf378a2e-c330-44eb-91bc-a62c0dd2f7fc',
  'fbdaf707-7868-4125-bdf7-defcfec70d80',
  '7d915e01-f490-4a0a-b33d-4ce0e0fca7ca',
  'aaec808a-b6e5-42ca-a1b1-9b49927a02b6',
  'adc61ea7-aa8d-4be4-a0b8-9f992ef7cd4e',
  '511ed6df-d992-473c-ba7d-e2474eeb535e',
  'cbd4b1e4-95ed-4175-a83b-6475afae43cd',
  'eda9e420-3962-4153-88ee-b8992f3d1e4f',
  '4bafe300-33e8-4ae1-bf02-1bcd143b2a4e',
  '09732c36-8b23-4634-941b-458efb5bf7db',
  '5d2907b0-55e9-4995-9041-ec7fb78e6aaa',
  'f7fba027-cf66-4e53-8ab3-836afc3af208',
  'f33fd57a-cfd7-4f63-b981-8dbaf70fc57b'
);

-- Delete duplicate users
DELETE FROM public.users WHERE id IN (
  '912bcc0b-d21f-479b-9a22-10a44592d792',
  'bf378a2e-c330-44eb-91bc-a62c0dd2f7fc',
  'fbdaf707-7868-4125-bdf7-defcfec70d80',
  '7d915e01-f490-4a0a-b33d-4ce0e0fca7ca',
  'aaec808a-b6e5-42ca-a1b1-9b49927a02b6',
  'adc61ea7-aa8d-4be4-a0b8-9f992ef7cd4e',
  '511ed6df-d992-473c-ba7d-e2474eeb535e',
  'cbd4b1e4-95ed-4175-a83b-6475afae43cd',
  'eda9e420-3962-4153-88ee-b8992f3d1e4f',
  '4bafe300-33e8-4ae1-bf02-1bcd143b2a4e',
  '09732c36-8b23-4634-941b-458efb5bf7db',
  '5d2907b0-55e9-4995-9041-ec7fb78e6aaa',
  'f7fba027-cf66-4e53-8ab3-836afc3af208',
  'f33fd57a-cfd7-4f63-b981-8dbaf70fc57b'
);