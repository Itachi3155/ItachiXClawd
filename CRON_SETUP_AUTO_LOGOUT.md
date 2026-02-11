# Auto-Logout Cron-Job Einrichtung

## Zweck
Automatisches Ausstempeln von Agenten, die länger als 12 Stunden eingestempelt sind.

## Schritt 1: Edge Function
Die Edge Function `auto-logout-stale-sessions` wurde bereits erstellt und wird automatisch deployed.

## Schritt 2: Cron-Job einrichten

### Im Supabase SQL-Editor folgenden Code ausführen:

```sql
-- Aktiviere pg_cron und pg_net Extensions (falls noch nicht geschehen)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Erstelle Cron-Job: Alle 15 Minuten prüfen
SELECT cron.schedule(
  'auto-logout-stale-sessions',
  '*/15 * * * *', -- Alle 15 Minuten
  $$
  SELECT
    net.http_post(
        url:='https://mojywttqacdbsqlnjvea.supabase.co/functions/v1/auto-logout-stale-sessions',
        headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vanl3dHRxYWNkYnNxbG5qdmVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNDU5NjEsImV4cCI6MjA3MTYyMTk2MX0.luq9rgpqLWcBpBGD-bJ8qQTbuz0LUyGbW03ABP6n3Ns"}'::jsonb,
        body:=concat('{"time": "', now(), '"}')::jsonb
    ) as request_id;
  $$
);
```

## Schritt 3: Cron-Jobs verwalten

### Alle Cron-Jobs anzeigen:
```sql
SELECT * FROM cron.job;
```

### Cron-Job löschen (falls nötig):
```sql
SELECT cron.unschedule('auto-logout-stale-sessions');
```

### Cron-Job Historie anzeigen:
```sql
SELECT * FROM cron.job_run_details 
WHERE jobname = 'auto-logout-stale-sessions' 
ORDER BY start_time DESC 
LIMIT 10;
```

## Funktionsweise

1. **Alle 15 Minuten** wird die Edge Function aufgerufen
2. Die Funktion sucht nach work_sessions mit:
   - `status IN ('logged_in', 'small_pause', 'large_pause')`
   - `end_time IS NULL`
   - `start_time < NOW() - INTERVAL '12 hours'`
3. Gefundene Sessions werden automatisch beendet:
   - `end_time = NOW()`
   - `status = 'finished'`
4. Der `calculate_work_hours()` Trigger berechnet automatisch die finalen Stunden

## Logs prüfen

Im Supabase Dashboard → Edge Functions → `auto-logout-stale-sessions` → Logs

Dort siehst du:
- Anzahl der gefundenen Sessions
- Details zu jedem Auto-Logout (Agent, Datum, Dauer)
- Fehler (falls welche auftreten)

## Anpassungen

### Andere Zeitspanne (z.B. 10 Stunden):
Ändere in der Edge Function Zeile 26:
```typescript
twelveHoursAgo.setHours(twelveHoursAgo.getHours() - 10); // Statt -12
```

### Andere Cron-Frequenz:
- Alle 30 Minuten: `'*/30 * * * *'`
- Jede Stunde: `'0 * * * *'`
- Täglich um 02:00 Uhr: `'0 2 * * *'`

## Benachrichtigungen (Optional)

Du kannst in der Edge Function zusätzlich eine Benachrichtigung an den Agent senden:

```typescript
// Nach dem Update der Session
await supabaseAdmin.from('notifications').insert({
  agent_id: session.agent_id,
  type: 'system',
  title: 'Automatisch ausgestempelt',
  message: `Du wurdest nach 12 Stunden automatisch ausgestempelt.`,
  created_by_name: 'System',
  created_by_role: 'SYSTEM'
});
```
