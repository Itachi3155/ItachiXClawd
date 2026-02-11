# Stempelzeiten-Workflow: Datenfluss & Berechnungen

## Datenfluss-Übersicht

### 1. Agent stempelt ein (Frontend)
- **Komponente:** `TimeTrackingCard.tsx` → `handleTimeTracking('start')`
- **DB-Operation:** INSERT `work_sessions` (status='logged_in', start_time=NOW())
- **Trigger:** `calculate_work_hours()` wird BEFORE INSERT ausgeführt

### 2. DB-Trigger berechnet Sollstunden
Der `calculate_work_hours()` Trigger wird bei jedem INSERT/UPDATE automatisch ausgeführt und berechnet:

**Priorität für Soll-Stunden:**
1. **shift_overrides** (WMF tagesspezifisch) - Höchste Priorität
   - Beispiel: "Agent X arbeitet am 15.11. 10:00-18:00 statt regulär"
2. **shift_plans** (WMF Stundenplan) - **HAUPTQUELLE**
   - WMF erstellt projektbasierten Stundenplan
   - Verknüpfung: `shift_assignments` + `shift_plans`
   - Beispiel: "Projekt CallCenter: 08:00-16:30 (8.5h)"
3. **weekly_schedules** (Teamleiter Wochenplan) - Fallback
   - Teamleiter erstellt wiederkehrenden Wochenplan
   - Beispiel: "Agent Y: Mo-Fr 09:00-17:00, Sa frei"
4. **Kein Plan** → `planned_hours = 0`

**Ergebnis:** `planned_hours` wird gesetzt

### 3. Agent macht Pause
- **Frontend:** UPDATE `work_sessions` SET status='small_pause', current_pause_start=NOW()
- **DB:** Status-Änderung wird gespeichert
- **Trigger:** Berechnet laufende Pause mit in die Statistik

### 4. Agent beendet Pause
- **Frontend:** JSONB Array Push: `small_pauses = [...existing, {start, end}]`
- **DB:** UPDATE `work_sessions` SET small_pauses=[...], current_pause_start=NULL, status='logged_in'
- **Trigger:** Summiert alle abgeschlossenen Pausen aus JSONB Arrays

### 5. Agent stempelt aus
- **Frontend:** UPDATE `work_sessions` SET end_time=NOW(), status='finished'
- **Trigger berechnet:**
  - `gross_hours = end_time - start_time`
  - `net_hours = gross_hours - (small_pauses + large_pauses)`
  - `delta_hours = net_hours - planned_hours`

### 6. Dashboard zeigt Daten
- **Komponente:** `WorkSessionOverview.tsx` → `get_current_work_session` RPC
- **RPC holt:** `work_sessions.*` inkl. JSONB Pausen (`small_pauses`, `large_pauses`)
- **Anzeige:** Live-Aktualisierung alle 10 Sekunden

---

## Berechnungslogik

### Brutto-Stunden (Gross Hours)
```
IF end_time IS NOT NULL:
  gross_hours = end_time - start_time
ELSE:
  gross_hours = NOW() - start_time  (Live-Berechnung)
```

### Pausen
- **Kleine Pausen:** Summe aller `small_pauses` JSONB Array-Einträge
  - **Frontend-Validierung:** Max 30 Minuten pro Pause
- **Große Pausen:** Summe aller `large_pauses` JSONB Array-Einträge
  - **Frontend-Validierung:** Min 30 Minuten pro Pause
- **Laufende Pause:** `current_pause_start` wird zur Gesamtzeit addiert

**Berechnung:**
```sql
FOR each pause IN small_pauses:
  small_pause_total += pause.end - pause.start

FOR each pause IN large_pauses:
  large_pause_total += pause.end - pause.start

IF current_pause_start IS NOT NULL:
  IF status = 'small_pause':
    small_pause_total += NOW() - current_pause_start
  ELIF status = 'large_pause':
    large_pause_total += NOW() - current_pause_start
```

### Netto-Stunden (Net Hours / Produktivzeit)
```
net_hours = gross_hours - (small_pauses + large_pauses)
net_hours = MAX(0, net_hours)  // Niemals negativ
```

### Delta (Soll/Ist-Vergleich)
```
delta_hours = net_hours - planned_hours
```

**Interpretation:**
- **Positiv (z.B. +0.5):** Agent hat 0.5h Überstunden gemacht
- **Negativ (z.B. -1.2):** Agent hat 1.2h Minusstunden
- **Null (0.0):** Perfekte Erfüllung

---

## Datenquellen für Soll-Stunden

### 1. shift_overrides (Höchste Priorität)
**Tabelle:** `shift_overrides`
**Zweck:** WMF kann einzelne Tage überschreiben
**Felder:**
- `agent_id`, `date`, `shift_type`, `shift_start`, `shift_end`

**Beispiel:**
```sql
-- WMF überschreibt 15.11.2025 für Agent X
INSERT INTO shift_overrides (agent_id, date, shift_start, shift_end, shift_type)
VALUES ('agent-uuid', '2025-11-15', '10:00', '18:00', 'Sonderschicht');
```

### 2. shift_plans (HAUPTQUELLE - WMF Stundenplan)
**Tabellen:** `shift_plans` + `shift_assignments`
**Zweck:** WMF erstellt projektbasierten Stundenplan
**Felder:**
- `shift_plans`: `project_id`, `date`, `start_time`, `end_time`, `required_agents`
- `shift_assignments`: `shift_id`, `agent_id`, `status`

**Beispiel:**
```sql
-- WMF erstellt Schicht für Projekt "CallCenter"
INSERT INTO shift_plans (project_id, date, start_time, end_time, required_agents)
VALUES ('project-uuid', '2025-11-15', '08:00', '16:30', 5);

-- Agent wird zugewiesen
INSERT INTO shift_assignments (shift_id, agent_id, status)
VALUES ('shift-uuid', 'agent-uuid', 'assigned');

-- Resultat: planned_hours = 8.5
```

### 3. weekly_schedules (Fallback - Teamleiter)
**Tabelle:** `weekly_schedules`
**Zweck:** Teamleiter erstellt wiederkehrenden Wochenplan
**Felder:**
- `agent_id`, `week_start`, `shift_type`, `shift_start`, `shift_end`, `work_days[]`, `day_off`

**Beispiel:**
```sql
-- Teamleiter plant Agent Y für Woche vom 11.11.2025
INSERT INTO weekly_schedules (
  agent_id, week_start, shift_start, shift_end, work_days, day_off
)
VALUES (
  'agent-uuid', '2025-11-11', '09:00', '17:00', ARRAY[1,2,3,4,5], 6
);
-- work_days: [1,2,3,4,5] = Mo-Fr
-- day_off: 6 = Samstag

-- Resultat: planned_hours = 8.0 für Mo-Fr
```

### 4. Kein Plan
Wenn keine der Quellen Daten liefert:
```
planned_hours = 0
```

---

## Validierungen

### Frontend (TimeTrackingCard.tsx)
- **Kleine Pause:** Dauer ≤ 30 Minuten (bei Pausenende geprüft)
- **Große Pause:** Dauer ≥ 30 Minuten (bei Pausenende geprüft)
- **Status-Übergänge:** Nur erlaubte Wechsel (logged_in → small_pause → logged_in)

### Datenbank (CHECK CONSTRAINT)
```sql
ALTER TABLE work_sessions 
ADD CONSTRAINT work_sessions_status_check 
CHECK (status IN ('logged_out', 'logged_in', 'small_pause', 'large_pause', 'finished'));
```

---

## Status-Definitionen

| Status         | Bedeutung                     | Nächster Status              |
|----------------|-------------------------------|------------------------------|
| `logged_out`   | Noch nicht eingestempelt      | `logged_in`                  |
| `logged_in`    | Aktiv arbeitend               | `small_pause`, `large_pause`, `finished` |
| `small_pause`  | In kleiner Pause (max 30 Min) | `logged_in`                  |
| `large_pause`  | In großer Pause (min 30 Min)  | `logged_in`                  |
| `finished`     | Ausgestempelt                 | -                            |

---

## Materialized View: agent_work_summary

Die `agent_work_summary` View zeigt aggregierte Daten für alle Agenten und Tage.

**Wichtig:** Die View nutzt **nicht** eigene Berechnungslogik, sondern vertraut auf:
- `work_sessions.planned_hours` (vom Trigger berechnet)
- `work_sessions.net_hours` (vom Trigger berechnet)
- `work_sessions.delta_hours` (vom Trigger berechnet)

**Vorteil:** Eine "Source of Truth" (der Trigger), die View zeigt nur Daten an.

**Aktualisierung:**
```sql
REFRESH MATERIALIZED VIEW CONCURRENTLY public.agent_work_summary;
```

---

## Troubleshooting

### Problem: Soll-Stunden sind 0, obwohl Plan existiert
**Lösung:**
1. Prüfe Reihenfolge: `shift_overrides` > `shift_plans` > `weekly_schedules`
2. Stelle sicher, dass `shift_assignments` Eintrag existiert
3. Prüfe `project_id` in `shift_plans` und `work_sessions` übereinstimmt

### Problem: Pausen werden nicht angezeigt
**Lösung:**
1. Prüfe ob `small_pauses` / `large_pauses` JSONB Arrays befüllt sind
2. Frontend muss `calculateTotalPauseMinutes()` Funktion nutzen
3. Alte Felder (`pause_small_total_minutes`) sind deprecated

### Problem: Delta-Stunden stimmen nicht
**Lösung:**
1. Trigger wird automatisch bei INSERT/UPDATE ausgeführt
2. Manuelle Korrekturen müssen `calculate_work_hours()` manuell aufrufen
3. Prüfe ob `net_hours` und `planned_hours` korrekt berechnet sind

---

## API-Funktionen

### `get_current_work_session(agent_user_id UUID)`
Gibt die aktuelle Work Session des Agents zurück (inkl. JSONB Pausen).

**Beispiel:**
```sql
SELECT * FROM get_current_work_session('agent-uuid');
```

**Rückgabe:** `small_pauses`, `large_pauses`, `planned_hours`, `net_hours`, `delta_hours`, etc.

---

## Migration History

| Datum      | Migration                                   | Zweck                                    |
|------------|---------------------------------------------|------------------------------------------|
| 2025-11-14 | `consolidate_calculate_work_hours.sql`      | WMF-Priorität für Soll-Stunden           |
| 2025-11-14 | `extend_get_current_work_session.sql`       | JSONB Pausen zu RPC hinzufügen           |
| 2025-11-14 | `standardize_status_values.sql`             | Status standardisieren + CHECK CONSTRAINT|
| 2025-11-14 | `update_agent_work_summary.sql`             | View nutzt Trigger-Berechnungen          |
