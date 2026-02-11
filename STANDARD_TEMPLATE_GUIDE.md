# Standard-Schichtvorlagen - Benutzerhandbuch

## Übersicht

Das System unterstützt jetzt **Standard-Schichtvorlagen**, die automatisch beim ersten Zugriff auf ein Projekt erstellt werden und sowohl **Wochentags- als auch Samstags-Schichten** enthalten.

## Automatische Erstellung

### Beim ersten Laden
Wenn du zum ersten Mal die Schichtplanung öffnest, erstellt das System automatisch eine **Standard-Vorlage** mit:

**Wochentags-Schichten (Mo-Fr):**
- 🌅 Frühschicht: 08:00 - 16:30
- 🌞 Mittelschicht: 09:30 - 18:00  
- 🌙 Spätschicht: 11:30 - 20:00

**Samstags-Schichten:**
- 🌅 Frühschicht Samstag: 09:00 - 17:00
- 🌙 Spätschicht Samstag: 12:00 - 20:00

## Features

### ⭐ Standard-Markierung

- **Nur eine** Vorlage pro Projekt kann als Standard markiert sein
- Die Standard-Vorlage wird im Auto-Fill automatisch vorausgewählt
- Standard-Vorlagen sind mit einem ⭐ **Star-Badge** gekennzeichnet
- Standard-Vorlagen können **nicht gelöscht** werden (nur bearbeitet)

### 🔄 Standard-Vorlage ändern

**So markierst du eine andere Vorlage als Standard:**

1. Gehe zu **Schichtvorlagen**
2. Klicke auf das **Stern-Symbol** (⭐) bei der gewünschten Vorlage
3. Bestätige die Aktion
4. Die alte Standard-Vorlage verliert automatisch den Standard-Status

### ✏️ Standard-Vorlage bearbeiten

Du kannst die Standard-Vorlage jederzeit anpassen:

1. Klicke auf **Bearbeiten** (✏️) bei der Standard-Vorlage
2. Ändere Schichtzeiten, Namen oder Wochentage
3. **Speichern**
4. Die Änderungen werden sofort im Auto-Fill verwendet

## Auto-Fill Integration

### Automatische Verwendung

Wenn du **Auto-Fill** öffnest:
- ✅ Die Standard-Vorlage wird automatisch geladen
- ✅ Alle definierten Schichten (Mo-Fr + Samstag) werden erkannt
- ✅ Samstags-Arbeiter bekommen automatisch die richtigen Samstags-Schichten

### Vorlagenauswahl im Auto-Fill

Im Auto-Fill Dialog siehst du:
```
Schichtvorlage: [Standard-Schichten (Standard) ▼]
✓ Verwendet die Standard-Vorlage mit Samstags-Schichten
```

Du kannst jederzeit eine andere Vorlage auswählen, aber die Standard-Vorlage ist vorausgewählt.

## Samstags-Schichten richtig definieren

### ✅ Korrekte Definition

Für Samstags-Schichten **muss** `days: [6]` gesetzt sein:

```json
{
  "name": "Frühschicht Samstag",
  "start_time": "09:00",
  "end_time": "17:00",
  "days": [6]  // ← Wichtig: Tag 6 = Samstag
}
```

### Wochentage-Kodierung
- **1** = Montag
- **2** = Dienstag
- **3** = Mittwoch
- **4** = Donnerstag
- **5** = Freitag
- **6** = Samstag ⭐

### Mehrere Tage kombinieren

Eine Schicht kann auch für mehrere Tage gelten:

```json
{
  "name": "Standard-Schicht",
  "start_time": "08:00",
  "end_time": "16:30",
  "days": [1, 2, 3, 4, 5]  // Mo-Fr
}
```

## Auto-Fill Verhalten

### Wie Samstags-Schichten zugewiesen werden

1. **System analysiert die Vorlage:**
   - Erkennt Schichten mit `days: [6]` als Samstags-Schichten
   - Trennt Wochentags- von Samstags-Schichten

2. **Für Samstags-Arbeiter:**
   - **Mo-Fr**: Bekommen die normalen Wochentags-Schichten (z.B. Frühschicht 08:00-16:30)
   - **Samstag**: Bekommen die speziellen Samstags-Schichten (z.B. Frühschicht Samstag 09:00-17:00)

3. **Automatische Overrides:**
   - Wenn Samstag andere Zeiten hat als Mo-Fr, wird automatisch ein `shift_override` erstellt
   - Im Wochenplan werden die korrekten Zeiten angezeigt

### Beispiel-Szenario

**Vorlage:**
- Frühschicht Mo-Fr: 08:00-16:30
- Frühschicht Samstag: 09:00-17:00

**Agent "Max" ist Samstags-Arbeiter (5 Tage, davon 1x Samstag):**

| Tag | Schicht | Zeiten |
|-----|---------|--------|
| Mo | Frühschicht | 08:00-16:30 |
| Di | Frühschicht | 08:00-16:30 |
| Mi | Frei | - |
| Do | Frühschicht | 08:00-16:30 |
| Fr | Frühschicht | 08:00-16:30 |
| **Sa** | **Frühschicht Samstag** | **09:00-17:00** ✅ |
| So | Frei | - |

→ Samstag bekommt automatisch die richtigen Zeiten!

## Häufige Fragen (FAQ)

### ❓ Was passiert, wenn ich keine Samstags-Schichten definiere?

Das System verwendet dann die normalen Wochentags-Schichten auch für Samstag. Beispiel:
- Wenn nur "Frühschicht" mit `days: [1,2,3,4,5]` definiert ist
- Samstags-Arbeiter bekommen trotzdem eine Schicht
- Sie haben am Samstag die gleichen Zeiten wie Mo-Fr

### ❓ Kann ich die Standard-Vorlage löschen?

**Nein.** Die Standard-Vorlage kann nicht gelöscht werden, um sicherzustellen, dass immer eine funktionsfähige Basis-Konfiguration vorhanden ist. Du kannst sie aber:
- ✏️ Bearbeiten
- ⭐ Durch eine andere Vorlage als Standard ersetzen

### ❓ Wie erstelle ich eine eigene Standard-Vorlage?

1. Erstelle eine neue Schichtvorlage mit deinen gewünschten Schichten
2. Klicke auf das **Stern-Symbol** (⭐) bei dieser Vorlage
3. Bestätige → Die neue Vorlage wird zum Standard

### ❓ Was ist der Unterschied zwischen Standard-Vorlage und normalen Vorlagen?

| Feature | Standard-Vorlage | Normale Vorlage |
|---------|------------------|-----------------|
| Automatisch vorausgewählt im Auto-Fill | ✅ | ❌ |
| Stern-Badge | ✅ | ❌ |
| Kann gelöscht werden | ❌ | ✅ |
| Kann bearbeitet werden | ✅ | ✅ |
| Anzahl pro Projekt | Genau 1 | Unbegrenzt |

### ❓ Meine Samstags-Schichten werden nicht erkannt - warum?

Prüfe folgendes:
1. ✅ Ist `days: [6]` bei der Samstags-Schicht gesetzt?
2. ✅ Ist die Vorlage im Auto-Fill ausgewählt?
3. ✅ Hast du "Samstags-Arbeiter" > 0 eingestellt?

### ❓ Kann ich verschiedene Samstags-Schichttypen haben?

**Ja!** Du kannst mehrere Samstags-Schichten definieren:

```json
{
  "shifts": [
    {"name": "Frühschicht", "start_time": "08:00", "end_time": "16:30", "days": [1,2,3,4,5]},
    {"name": "Spätschicht", "start_time": "11:30", "end_time": "20:00", "days": [1,2,3,4,5]},
    {"name": "Samstag Kurz", "start_time": "09:00", "end_time": "15:00", "days": [6]},
    {"name": "Samstag Lang", "start_time": "10:00", "end_time": "18:00", "days": [6]}
  ]
}
```

Das System verteilt die Samstags-Arbeiter dann auf die verfügbaren Samstags-Schichten.

## Best Practices

### 1. Standard-Vorlage als Basis nutzen
- Passe die automatisch erstellte Standard-Vorlage an deine Bedürfnisse an
- Sie ist ein guter Ausgangspunkt für die meisten Projekte

### 2. Klare Namen verwenden
- ✅ "Frühschicht Samstag" statt nur "Samstag"
- ✅ "Spätschicht Wochenende" statt "WE"
- Eindeutige Namen helfen beim Verständnis

### 3. Konsistente Zeiten
- Wenn möglich, ähnliche Schichtlängen verwenden
- Beispiel: 8,5 Stunden Mo-Fr, 8 Stunden Samstag

### 4. Testen nach Änderungen
- Nach Bearbeitung der Standard-Vorlage: Einmal Auto-Fill durchführen
- Prüfen, ob Samstags-Schichten korrekt zugewiesen werden

## Troubleshooting

### Problem: "Standard-Vorlage wurde nicht erstellt"

**Lösung:**
1. Überprüfe, ob du angemeldet bist
2. Lade die Seite neu (F5)
3. Das System erstellt die Vorlage automatisch beim nächsten Laden

### Problem: "Samstags-Schichten werden ignoriert"

**Checkliste:**
- [ ] Vorlage hat Schichten mit `days: [6]`
- [ ] Vorlage ist im Auto-Fill ausgewählt
- [ ] "Samstags-Arbeiter (5 Tage)" ist > 0
- [ ] Genug Agenten im Projekt verfügbar

### Problem: "Kann Standard-Vorlage nicht als Standard markieren"

Das passiert, wenn die Vorlage bereits Standard ist. Schau nach dem ⭐ Stern-Badge - wenn vorhanden, ist sie bereits Standard.

## Technische Details

### Datenbank-Schema

Die `shift_templates` Tabelle hat jetzt:
```sql
- is_default: boolean (Standard: false)
- Unique Constraint: Nur eine Standard-Vorlage pro project_id
```

### Automatische Override-Erstellung

Wenn eine Samstags-Schicht **andere Zeiten** hat als die Wochentags-Schicht:
1. System erstellt einen Eintrag in `shift_overrides`
2. Dieser Override gilt **nur für Samstag** dieser Woche
3. Im Wochenplan wird der Override automatisch angezeigt

### API-Verhalten

```javascript
// Vorlage mit is_default abrufen
const { data } = await supabase
  .from('shift_templates')
  .select('*')
  .eq('project_id', projectId)
  .eq('is_default', true)
  .single();

// Neue Vorlage als Standard setzen
await supabase
  .from('shift_templates')
  .update({ is_default: true })
  .eq('id', templateId);
```

## Support

Bei Problemen oder Fragen:
1. Prüfe diese Anleitung
2. Schau in die Console-Logs (F12 → Console)
3. Kontaktiere den Support mit Screenshots
