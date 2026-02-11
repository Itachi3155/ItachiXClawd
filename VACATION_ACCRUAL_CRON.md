# Automatische monatliche Urlaubstage-Erhöhung

## Übersicht

Diese Edge Function erhöht automatisch die Urlaubstage aller Agenten um **1,6667 Tage pro Monat** (entspricht 20 Tagen pro Jahr).

## Funktionsweise

1. Am 1. jedes Monats wird die Edge Function `monthly-vacation-accrual` aufgerufen
2. Für jeden Agenten wird geprüft, ob bereits in diesem Monat aktualisiert wurde
3. Falls nicht, werden die `remaining_vacation_days` um 1,6667 erhöht
4. Eine Benachrichtigung wird an den Agenten gesendet

## HR Workflow

- **Einmalige Einrichtung:** HR trägt den bestehenden Resturlaub jedes Mitarbeiters ein (`remaining_vacation_days`)
- **Danach automatisch:** Die monatliche Erhöhung läuft automatisch
- **Manuelle Korrektur:** HR kann jederzeit den Wert manuell anpassen

## Cron-Job Einrichtung

### Voraussetzungen

Die folgenden PostgreSQL-Extensions müssen in Supabase aktiviert sein:
- `pg_cron`
- `pg_net`

Diese können im Supabase Dashboard unter **Database > Extensions** aktiviert werden.

### SQL für den Cron-Job

Führen Sie folgendes SQL im Supabase SQL Editor aus:

```sql
-- Aktiviere die Extensions (falls noch nicht aktiviert)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Erstelle den Cron-Job für die monatliche Urlaubstage-Erhöhung
-- Läuft am 1. jedes Monats um 00:05 Uhr UTC
SELECT cron.schedule(
  'monthly-vacation-accrual',
  '5 0 1 * *',
  $$
  SELECT net.http_post(
    url:='https://mojywttqacdbsqlnjvea.supabase.co/functions/v1/monthly-vacation-accrual',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vanl3dHRxYWNkYnNxbG5qdmVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNDU5NjEsImV4cCI6MjA3MTYyMTk2MX0.luq9rgpqLWcBpBGD-bJ8qQTbuz0LUyGbW03ABP6n3Ns"}'::jsonb,
    body:='{}'::jsonb
  ) as request_id;
  $$
);
```

## Cron-Job Verwaltung

### Status prüfen

```sql
-- Alle geplanten Cron-Jobs anzeigen
SELECT * FROM cron.job;

-- Ausführungshistorie anzeigen
SELECT * FROM cron.job_run_details 
WHERE jobname = 'monthly-vacation-accrual'
ORDER BY start_time DESC 
LIMIT 10;
```

### Cron-Job deaktivieren

```sql
-- Job pausieren (deaktivieren)
UPDATE cron.job SET active = false WHERE jobname = 'monthly-vacation-accrual';

-- Job wieder aktivieren
UPDATE cron.job SET active = true WHERE jobname = 'monthly-vacation-accrual';
```

### Cron-Job löschen

```sql
SELECT cron.unschedule('monthly-vacation-accrual');
```

### Manuell ausführen (zum Testen)

```sql
SELECT net.http_post(
  url:='https://mojywttqacdbsqlnjvea.supabase.co/functions/v1/monthly-vacation-accrual',
  headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vanl3dHRxYWNkYnNxbG5qdmVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwNDU5NjEsImV4cCI6MjA3MTYyMTk2MX0.luq9rgpqLWcBpBGD-bJ8qQTbuz0LUyGbW03ABP6n3Ns"}'::jsonb,
  body:='{}'::jsonb
) as request_id;
```

## Logs prüfen

Die Edge Function Logs können im Supabase Dashboard eingesehen werden:
**Edge Functions > monthly-vacation-accrual > Logs**

## Berechnungsbeispiel

| Monat | Aktion | remaining_vacation_days |
|-------|--------|-------------------------|
| Start | HR setzt Startwert | 8,00 |
| 1. Feb | +1,6667 | 9,67 |
| 1. Mär | +1,6667 | 11,33 |
| 1. Apr | +1,6667 | 13,00 |
| ... | ... | ... |
| 1. Jan (nächstes Jahr) | +1,6667 | 28,00 |

## Fehlerbehandlung

- **Doppelte Updates:** Die Funktion prüft `last_vacation_update` und überspringt Agenten, die bereits in diesem Monat aktualisiert wurden
- **Benachrichtigungsfehler:** Falls eine Benachrichtigung nicht erstellt werden kann, wird der Prozess fortgesetzt
- **Logging:** Alle Aktionen werden geloggt und können in den Edge Function Logs eingesehen werden
