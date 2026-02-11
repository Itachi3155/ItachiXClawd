

# Fix: Dashboard-Berechnung auf Vertragsstunden (monthly_contract_hours) umstellen

## Aktuelles Problem

Der Dashboard-Calculator (`agentHoursCalculator.ts`) berechnet Soll-Stunden Tag fuer Tag aus `weekly_schedules`. Wenn Schedules fehlen, entstehen falsche Plus-Stunden (+70h). Das ist fehleranfaellig und nicht das, was HR vorgibt.

## Neue Logik

HR legt pro Agent die `monthly_contract_hours` fest (z.B. 160h Vollzeit, 80h Teilzeit). Diese werden als Soll-Grundlage verwendet, nicht die einzelnen Schedules.

Es existiert bereits eine Datenbank-Funktion `get_agent_monthly_contract_status`, die genau diese Berechnung macht:

```text
Vertragsstunden:       160h/Monat (von HR festgelegt)
Erwartete Arbeitstage: ~22 Tage (Werktage im Monat)
Stunden pro Tag:       160h / 22 = 7.27h
Krank-/Urlaubstage:    z.B. 2 Tage abziehen
Bereinigte Soll:       7.27h x 20 = 145.5h
Ist-Stunden:           148h (aus work_sessions)
Delta:                 +2.5h (echte Plus-Stunden)
```

## Aenderungen

### Datei: `src/lib/utils/agentHoursCalculator.ts`

Die komplexe Schedule-basierte Berechnung wird ersetzt durch einen Aufruf der bestehenden RPC-Funktion, allerdings fuer **jeden Monat** vom Einstellungsdatum bis heute. So werden die Vertragsstunden monatsweise korrekt berechnet.

```text
Fuer jeden Monat seit Einstellungsdatum:
  1. Rufe get_agent_monthly_contract_status(agent_id, monats_start, monats_ende)
  2. Summiere adjusted_contract_hours (= bereinigte Soll-Stunden)
  3. Summiere total_net_hours (= Ist-Stunden)
  4. Delta = Summe Ist - Summe Soll
```

### Datei: `src/pages/dashboards/AgentDashboard.tsx`

Keine Aenderung noetig - ruft weiterhin `calculateAgentTotalHours(agentId)` auf und zeigt `totalPlannedHours`, `totalActualHours` und `plusMinusHours` an.

### Datei: `src/pages/teamleader/TeamOverview.tsx`

Keine Aenderung noetig - nutzt dieselbe Funktion.

## Ergebnis

- Soll-Stunden basieren auf dem, was HR festlegt (Vertragsstunden)
- Teilzeit-Agenten (z.B. 80h) werden korrekt berechnet
- Krank- und Urlaubstage reduzieren die Soll-Stunden anteilig
- Keine Abhaengigkeit mehr von lueckenhaften weekly_schedules
- Plus-Stunden entstehen nur, wenn tatsaechlich mehr als die Vertragszeit gearbeitet wird
