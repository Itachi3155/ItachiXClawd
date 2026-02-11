# Automatische Ablehnung vergangener Urlaubsantraege

## Uebersicht

Diese Edge Function lehnt automatisch alle offenen Urlaubsantraege ab, deren Enddatum in der Vergangenheit liegt.

## Funktionsweise

1. Die Edge Function `auto-reject-past-vacations` wird taeglich aufgerufen
2. Alle Urlaubsantraege mit Status "requested" und end_date < heute werden gesucht
3. Diese Antraege werden automatisch auf "rejected" gesetzt
4. Eine Benachrichtigung wird an den Agenten gesendet

## Cron-Job Einrichtung

### SQL fuer den Cron-Job

Fuehren Sie folgendes SQL im Supabase SQL Editor aus:

```sql
-- Aktiviere die Extensions (falls noch nicht aktiviert)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Erstelle den Cron-Job fuer die automatische Ablehnung vergangener Urlaubsantraege
-- Laeuft taeglich um 00:10 Uhr UTC
SELECT cron.schedule(
  'auto-reject-past-vacations',
  '10 0 * * *',
  $$
  SELECT net.http_post(
    url:='https://mojywttqacdbsqlnjvea.supabase.co/functions/v1/auto-reject-past-vacations',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vanl3dHRxYWNkYnNxbG5qdmVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNDU5NjEsImV4cCI6MjA3MTYyMTk2MX0.luq9rgpqLWcBpBGD-bJ8qQTbuz0LUyGbW03ABP6n3Ns"}'::jsonb,
    body:='{}'::jsonb
  ) as request_id;
  $$
);
```

## Cron-Job Verwaltung

### Status pruefen

```sql
-- Alle geplanten Cron-Jobs anzeigen
SELECT * FROM cron.job WHERE jobname = 'auto-reject-past-vacations';

-- Ausfuehrungshistorie anzeigen
SELECT * FROM cron.job_run_details 
WHERE jobname = 'auto-reject-past-vacations'
ORDER BY start_time DESC 
LIMIT 10;
```

### Cron-Job deaktivieren/aktivieren

```sql
-- Job pausieren (deaktivieren)
UPDATE cron.job SET active = false WHERE jobname = 'auto-reject-past-vacations';

-- Job wieder aktivieren
UPDATE cron.job SET active = true WHERE jobname = 'auto-reject-past-vacations';
```

### Cron-Job loeschen

```sql
SELECT cron.unschedule('auto-reject-past-vacations');
```

### Manuell ausfuehren (zum Testen)

```sql
SELECT net.http_post(
  url:='https://mojywttqacdbsqlnjvea.supabase.co/functions/v1/auto-reject-past-vacations',
  headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vanl3dHRxYWNkYnNxbG5qdmVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNDU5NjEsImV4cCI6MjA3MTYyMTk2MX0.luq9rgpqLWcBpBGD-bJ8qQTbuz0LUyGbW03ABP6n3Ns"}'::jsonb,
  body:='{}'::jsonb
) as request_id;
```

## Logs pruefen

Die Edge Function Logs koennen im Supabase Dashboard eingesehen werden:
**Edge Functions > auto-reject-past-vacations > Logs**

## Urlaubsplanung - Zukuenftige Berechnung

Die Urlaubsantrags-Seite berechnet jetzt automatisch:

1. **Aktuelle Urlaubstage**: Die momentan verfuegbaren Tage
2. **Zukuenftige Ansammlung**: 1,6667 Tage pro Monat bis zum Urlaubsstart
3. **Geschaetzte Tage bei Urlaubsstart**: Summe aus aktuell + zukuenftig angesammelt
4. **Verbleibend nach Urlaub**: Kann auch negativ sein (Minus-Urlaubstage erlaubt)

### Beispiel

- Aktuell: 5 Tage
- Urlaub in 6 Monaten: +10 Tage angesammelt
- Gesamt bei Urlaubsstart: 15 Tage
- Beantragte Tage: 10
- Verbleibend: 5 Tage
