# Schichtvorlagen - Anleitung

## Überblick
Schichtvorlagen ermöglichen es, vordefinierte Schichtmuster für die automatische Zuweisung zu speichern und wiederzuverwenden.

## Struktur einer Schichtvorlage

### Einfache Vorlage (Mo-Fr)
```json
{
  "shifts": [
    {
      "name": "frueh",
      "start_time": "08:00",
      "end_time": "16:30",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "mittel",
      "start_time": "09:30",
      "end_time": "18:00",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "spaet",
      "start_time": "11:30",
      "end_time": "20:00",
      "days": [1, 2, 3, 4, 5]
    }
  ]
}
```

### Erweiterte Vorlage mit Samstags-Schichten
```json
{
  "shifts": [
    {
      "name": "frueh",
      "start_time": "08:00",
      "end_time": "16:30",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "mittel",
      "start_time": "09:30",
      "end_time": "18:00",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "spaet",
      "start_time": "11:30",
      "end_time": "20:00",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "frueh_samstag",
      "start_time": "09:00",
      "end_time": "17:00",
      "days": [6]
    },
    {
      "name": "spaet_samstag",
      "start_time": "12:00",
      "end_time": "20:00",
      "days": [6]
    }
  ]
}
```

## Wochentage-Kodierung
- **1** = Montag
- **2** = Dienstag
- **3** = Mittwoch
- **4** = Donnerstag
- **5** = Freitag
- **6** = Samstag
- **7** = Sonntag (aktuell nicht unterstützt)

## Wie es funktioniert

### Auto-Fill Logik

1. **Standard-Arbeiter (Mo-Fr)**
   - Arbeiten 5 Tage (Mo-Fr)
   - Samstag + Sonntag frei
   - Bekommen die Schichten mit `days: [1,2,3,4,5]`

2. **Samstags-Arbeiter (5 Tage)**
   - Arbeiten 5 Tage aus Mo-Sa
   - Ein Wochentag ist frei (rotiert)
   - **Mo-Fr**: Bekommen die normalen Schichten
   - **Samstag**: Bekommen dedizierte Samstags-Schichten (falls definiert)
   - Wenn keine Samstags-Schicht definiert: Verwenden die normalen Schichtzeiten

3. **Überstunden-Arbeiter (6 Tage)**
   - Arbeiten Mo-Sa
   - Nur Sonntag frei
   - Gleiches Verhalten wie Samstags-Arbeiter

### Automatische Überschreibungen (Overrides)

Wenn eine Vorlage **separate Samstags-Schichten** definiert (z.B. andere Zeiten), wird automatisch ein `shift_override` für Samstag erstellt. Dies stellt sicher, dass:
- Mo-Fr: Normale Schichtzeiten gelten
- Samstag: Spezielle Samstags-Zeiten gelten

## Beispiel-Szenarien

### Szenario 1: Gleiche Zeiten für alle Tage
```json
{
  "shifts": [
    {
      "name": "frueh",
      "start_time": "08:00",
      "end_time": "16:30",
      "days": [1, 2, 3, 4, 5, 6]
    }
  ]
}
```
→ Alle Samstags-Arbeiter haben die gleichen Zeiten wie unter der Woche

### Szenario 2: Späterer Start am Samstag
```json
{
  "shifts": [
    {
      "name": "frueh",
      "start_time": "08:00",
      "end_time": "16:30",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "frueh_samstag",
      "start_time": "09:00",
      "end_time": "17:00",
      "days": [6]
    }
  ]
}
```
→ Mo-Fr: 08:00-16:30
→ Samstag: 09:00-17:00 (automatischer Override)

### Szenario 3: Verschiedene Schichttypen für Samstag
```json
{
  "shifts": [
    {
      "name": "frueh",
      "start_time": "08:00",
      "end_time": "16:30",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "spaet",
      "start_time": "11:30",
      "end_time": "20:00",
      "days": [1, 2, 3, 4, 5]
    },
    {
      "name": "samstag_kurz",
      "start_time": "10:00",
      "end_time": "16:00",
      "days": [6]
    }
  ]
}
```
→ Samstags-Arbeiter bekommen die `samstag_kurz` Schicht für Samstag

## Erstellen einer Vorlage

### Option 1: Über die UI (in Entwicklung)
1. Gehe zu Schichtplanung
2. Plane eine Woche manuell
3. Klicke auf "Vorlage erstellen"
4. Gib einen Namen und Beschreibung ein
5. Speichern

### Option 2: Direkt in der Datenbank
```sql
INSERT INTO shift_templates (project_id, name, description, template_data, created_by)
VALUES (
  'YOUR_PROJECT_ID',
  'Wochenend-Schichten',
  'Mit speziellen Samstags-Zeiten',
  '{
    "shifts": [
      {"name": "frueh", "start_time": "08:00", "end_time": "16:30", "days": [1,2,3,4,5]},
      {"name": "frueh_samstag", "start_time": "09:00", "end_time": "17:00", "days": [6]}
    ]
  }'::jsonb,
  'YOUR_USER_ID'
);
```

## Best Practices

1. **Eindeutige Namen**: Verwende klare Namen wie `frueh_samstag`, `spaet_samstag`
2. **Konsistente Zeiten**: Achte darauf, dass die Zeiten sinnvoll sind (End-Zeit > Start-Zeit)
3. **Testen**: Teste neue Vorlagen zuerst mit einer kleinen Gruppe von Agenten
4. **Dokumentation**: Füge eine aussagekräftige Beschreibung hinzu

## Fehlerbehebung

### Problem: Samstag bekommt falsche Zeiten
**Lösung**: Prüfe, ob die Vorlage dedizierte Samstags-Schichten mit `"days": [6]` enthält

### Problem: Keine Samstags-Zuweisungen
**Lösung**: Erhöhe die Anzahl der "Samstags-Arbeiter" im Auto-Fill Dialog

### Problem: Überschreibungen funktionieren nicht
**Lösung**: Prüfe, ob die `shift_overrides` Tabelle existiert und RLS-Policies korrekt sind
