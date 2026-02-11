# Schichttypen - Dokumentation

## Übersicht

Alle Schichttypen im System werden in **deutscher Sprache mit Großschreibung** gespeichert und angezeigt.

## Datenbank-Format (Canonical)

```
Frühschicht     → 08:00-16:30 (8,5h)
Mittelschicht   → 09:30-18:00 (8,5h)
Spätschicht     → 11:30-20:00 (8,5h)
Teilzeit        → 09:00-15:00 (6h)
Teilzeit_4h     → 09:00-13:00 (4h)
Teilzeit_6h     → 09:00-15:00 (6h)
Nachtschicht    → 22:00-06:00 (8h)
Wochenende      → 08:00-20:00 (12h)
Wochenende_Früh → 08:00-16:30 (8,5h)
Wochenende_Spät → 11:30-20:00 (8,5h)
Manuell         → Benutzerdefiniert
Frei            → Freier Tag
Krank           → Krankheitstag
Urlaub          → Urlaubstag
Nicht_geplant   → Keine Planung vorhanden
```

## Zentrale Konstanten

**Datei**: `src/lib/constants/shiftColors.ts`

Diese Datei enthält:
- `SHIFT_COLORS`: Tailwind-Klassen für visuelle Darstellung
- `SHIFT_LABELS`: Deutsche Bezeichnungen für UI
- `SHIFT_TIMES`: Start-/Endzeiten und Stunden pro Schicht
- Helper-Funktionen: `getShiftLabelWithTime()`, `getShiftTimes()`, `getShiftHours()`

## Migration

Die Migration von englischen auf deutsche Bezeichnungen erfolgte automatisch:
- Migration 1: Datennormalisierung (weekly_schedules & shift_overrides)
- Migration 2: get_wmf_live_status Funktion aktualisiert

**Alte Werte** (nicht mehr verwenden):
- ❌ `frueh`, `mittel`, `spaet`
- ❌ `teilzeit_4h`, `teilzeit_6h` (lowercase)
- ❌ `nicht_geplant` (lowercase)

**Neue Werte** (korrekt):
- ✅ `Frühschicht`, `Mittelschicht`, `Spätschicht`
- ✅ `Teilzeit_4h`, `Teilzeit_6h`
- ✅ `Nicht_geplant`

## Neue Schichttypen hinzufügen

### Schritt 1: Konstanten erweitern
`src/lib/constants/shiftColors.ts`
```typescript
export const SHIFT_COLORS = {
  // ... bestehende Typen
  NeuerTyp: 'bg-pink-500/20 text-pink-700 border-pink-500',
};

export const SHIFT_LABELS = {
  // ... bestehende Typen
  NeuerTyp: 'Neuer Typ',
};

export const SHIFT_TIMES = {
  // ... bestehende Typen
  NeuerTyp: { start: '10:00', end: '14:00', hours: 4.0 },
};
```

### Schritt 2: TypeScript-Type erweitern
`src/components/shift-planning/types.ts`
```typescript
export type ShiftType = 
  | 'Frühschicht'
  // ... bestehende Typen
  | 'NeuerTyp';
```

### Schritt 3: get_wmf_live_status Funktion aktualisieren
```sql
-- In der ORDER BY Klausel hinzufügen:
CASE COALESCE(si.shift_type, 'Nicht_geplant')
  WHEN 'Frühschicht' THEN 1
  -- ... bestehende Typen
  WHEN 'NeuerTyp' THEN 15
  ELSE 99
END
```

## Häufige Fehler

### ❌ Lokale Duplikate erstellen
```typescript
// FALSCH!
const SHIFT_COLORS = {
  Frühschicht: 'bg-blue-500',
  // ...
};
```

### ✅ Zentrale Konstanten importieren
```typescript
// RICHTIG!
import { SHIFT_COLORS, SHIFT_LABELS } from '@/lib/constants/shiftColors';
```

### ❌ Englische Mappings verwenden
```typescript
// FALSCH!
if (shift === 'frueh') { ... }
```

### ✅ Deutsche Typen verwenden
```typescript
// RICHTIG!
if (shift === 'Frühschicht') { ... }
```

## Vorteile

1. **Konsistenz**: Überall gleiche deutsche Bezeichnungen
2. **Wartbarkeit**: Nur eine Datei für Änderungen
3. **Lesbarkeit**: Deutscher Code für deutsches Team
4. **Typsicherheit**: TypeScript erkennt Fehler
5. **Datenintegrität**: Klare Struktur in der Datenbank
6. **Performance**: Keine Runtime-Mappings nötig
7. **Skalierbarkeit**: Neue Typen leicht hinzufügbar
