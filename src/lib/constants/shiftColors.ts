/**
 * ZENTRALE SCHICHTTYPEN-DEFINITIONEN
 * 
 * Diese Datei ist die einzige "Source of Truth" für Schichttypen!
 * - Datenbank speichert: "Frühschicht", "Mittelschicht", "Spätschicht" (Deutsche Großschreibung)
 * - Frontend zeigt: Gleiche deutsche Bezeichnungen
 * 
 * NIEMALS lokale Duplikate erstellen!
 */

export const SHIFT_COLORS = {
  // Hauptschichten (Datenbank-Format: Deutsche Großschreibung)
  Frühschicht: 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500',
  Mittelschicht: 'bg-green-500/20 text-green-600 dark:text-green-400 border-green-500',
  Spätschicht: 'bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500',
  
  // Varianten mit Nummer (gleiche Farben wie Basis)
  Frühschicht_2: 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500',
  Mittelschicht_2: 'bg-green-500/20 text-green-600 dark:text-green-400 border-green-500',
  Spätschicht_2: 'bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500',
  
  // Samstags-Schichten
  Frühschicht_Samstag: 'bg-blue-400/20 text-blue-600 dark:text-blue-400 border-blue-400',
  Spätschicht_Samstag: 'bg-purple-400/20 text-purple-600 dark:text-purple-400 border-purple-400',
  
  // Weitere Schichttypen
  Teilzeit: 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 border-yellow-500',
  Teilzeit_4h: 'bg-yellow-400/20 text-yellow-600 dark:text-yellow-400 border-yellow-400',
  Teilzeit_6h: 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 border-yellow-500',
  Nachtschicht: 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border-indigo-500',
  Wochenende: 'bg-pink-500/20 text-pink-600 dark:text-pink-400 border-pink-500',
  Wochenende_Früh: 'bg-blue-400/20 text-blue-600 dark:text-blue-400 border-blue-400',
  Wochenende_Spät: 'bg-purple-400/20 text-purple-600 dark:text-purple-400 border-purple-400',
  Manuell: 'bg-orange-500/20 text-orange-600 dark:text-orange-400 border-orange-500',
  Frei: 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500',
  Krank: 'bg-red-500/20 text-red-600 dark:text-red-400 border-red-500',
  Urlaub: 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500',
  Nicht_geplant: 'bg-gray-400/20 text-gray-600 dark:text-gray-400 border-gray-400',
} as const;

export const SHIFT_LABELS = {
  Frühschicht: 'Frühschicht',
  Mittelschicht: 'Mittelschicht',
  Spätschicht: 'Spätschicht',
  Teilzeit: 'Teilzeit',
  Teilzeit_4h: 'Teilzeit 4h',
  Teilzeit_6h: 'Teilzeit 6h',
  Nachtschicht: 'Nachtschicht',
  Wochenende: 'Wochenende',
  Wochenende_Früh: 'Wochenende Früh',
  Wochenende_Spät: 'Wochenende Spät',
  Manuell: 'Manuell',
  Frei: 'Frei',
  Krank: 'Krank',
  Urlaub: 'Urlaub',
  Nicht_geplant: 'Nicht geplant',
} as const;

export const SHIFT_TIMES = {
  Frühschicht: { start: '08:00', end: '16:30', hours: 8.5 },
  Mittelschicht: { start: '09:30', end: '18:00', hours: 8.5 },
  Spätschicht: { start: '11:30', end: '20:00', hours: 8.5 },
  Teilzeit: { start: '09:00', end: '15:00', hours: 6.0 },
  Teilzeit_4h: { start: '09:00', end: '13:00', hours: 4.0 },
  Teilzeit_6h: { start: '09:00', end: '15:00', hours: 6.0 },
  Nachtschicht: { start: '22:00', end: '06:00', hours: 8.0 },
  Wochenende: { start: '08:00', end: '20:00', hours: 12.0 },
  Wochenende_Früh: { start: '08:00', end: '16:30', hours: 8.5 },
  Wochenende_Spät: { start: '11:30', end: '20:00', hours: 8.5 },
} as const;

export type ShiftType = keyof typeof SHIFT_COLORS;

// Helper: Label mit Uhrzeiten
export function getShiftLabelWithTime(shiftType: ShiftType): string {
  const label = SHIFT_LABELS[shiftType];
  const times = SHIFT_TIMES[shiftType as keyof typeof SHIFT_TIMES];
  
  if (times) {
    return `${label} (${times.start}-${times.end})`;
  }
  return label;
}

// Helper: Nur Uhrzeiten
export function getShiftTimes(shiftType: ShiftType): string {
  const times = SHIFT_TIMES[shiftType as keyof typeof SHIFT_TIMES];
  return times ? `${times.start}-${times.end}` : '';
}

// Helper: Nur Stunden
export function getShiftHours(shiftType: ShiftType): number {
  const times = SHIFT_TIMES[shiftType as keyof typeof SHIFT_TIMES];
  return times ? times.hours : 0;
}
