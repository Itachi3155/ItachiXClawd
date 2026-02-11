import { useState, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { ShiftAssignment } from './useShiftPlanning';

export interface DraftChange {
  agentId: string;
  agentName: string;
  date: string;
  oldShift: ShiftAssignment | null;
  newShift: {
    shift_type: string;
    shift_start: string;
    shift_end: string;
    break_start?: string;
    break_end?: string;
  } | null;
  type: 'update' | 'delete' | 'swap';
}

export interface UseShiftPlanningDraftReturn {
  pendingChanges: Map<string, DraftChange>;
  hasUnsavedChanges: boolean;
  pendingChangesCount: number;
  addChange: (change: DraftChange) => void;
  removeChange: (key: string) => void;
  clearChanges: () => void;
  saveAllChanges: () => Promise<boolean>;
  isSaving: boolean;
  getDisplayShift: (agentId: string, date: string, originalShift: ShiftAssignment | null) => ShiftAssignment | null | 'pending';
}

export function useShiftPlanningDraft(
  projectId: string,
  currentWeek: Date,
  onSaveSuccess: () => void
): UseShiftPlanningDraftReturn {
  const [pendingChanges, setPendingChanges] = useState<Map<string, DraftChange>>(new Map());
  const [isSaving, setIsSaving] = useState(false);

  const hasUnsavedChanges = pendingChanges.size > 0;
  const pendingChangesCount = pendingChanges.size;

  const addChange = useCallback((change: DraftChange) => {
    const key = `${change.agentId}-${change.date}`;
    setPendingChanges(prev => {
      const newMap = new Map(prev);
      newMap.set(key, change);
      return newMap;
    });
  }, []);

  const removeChange = useCallback((key: string) => {
    setPendingChanges(prev => {
      const newMap = new Map(prev);
      newMap.delete(key);
      return newMap;
    });
  }, []);

  const clearChanges = useCallback(() => {
    setPendingChanges(new Map());
  }, []);

  const getDisplayShift = useCallback((
    agentId: string,
    date: string,
    originalShift: ShiftAssignment | null
  ): ShiftAssignment | null | 'pending' => {
    const key = `${agentId}-${date}`;
    const pendingChange = pendingChanges.get(key);
    
    if (!pendingChange) {
      return originalShift;
    }

    // Wenn es eine ausstehende Änderung gibt, zeige die neue Schicht
    if (pendingChange.newShift) {
      return {
        agent_id: agentId,
        agent_name: pendingChange.agentName,
        shift_type: pendingChange.newShift.shift_type,
        shift_start: pendingChange.newShift.shift_start,
        shift_end: pendingChange.newShift.shift_end,
        planned_hours: 8, // Wird später berechnet
        day_off: originalShift?.day_off || 0,
      };
    }

    // Löschung -> null zurückgeben
    return null;
  }, [pendingChanges]);

  const saveAllChanges = useCallback(async (): Promise<boolean> => {
    if (pendingChanges.size === 0) {
      toast.info('Keine Änderungen zum Speichern');
      return true;
    }

    setIsSaving(true);

    try {
      // Hole aktuellen Benutzer
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Nicht authentifiziert');

      const { data: currentUser } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (!currentUser) throw new Error('Benutzer nicht gefunden');

      const weekStart = format(currentWeek, 'yyyy-MM-dd');
      const errors: string[] = [];
      let successCount = 0;

      // Verarbeite alle ausstehenden Änderungen
      for (const [key, change] of pendingChanges) {
        try {
          if (change.type === 'delete' || change.newShift?.shift_type === 'frei') {
            // Setze als frei via Override
            await supabase
              .from('shift_overrides')
              .upsert({
                agent_id: change.agentId,
                date: change.date,
                shift_type: 'frei',
                shift_start: '00:00',
                shift_end: '00:00',
                created_by: currentUser.id
              }, {
                onConflict: 'agent_id,date'
              });
          } else if (change.newShift) {
            // Erstelle/Update Override mit neuer Schicht
            await supabase
              .from('shift_overrides')
              .upsert({
                agent_id: change.agentId,
                date: change.date,
                shift_type: change.newShift.shift_type,
                shift_start: change.newShift.shift_start,
                shift_end: change.newShift.shift_end,
                break_start: change.newShift.break_start || null,
                break_end: change.newShift.break_end || null,
                created_by: currentUser.id
              }, {
                onConflict: 'agent_id,date'
              });
          }
          successCount++;
        } catch (error) {
          console.error(`Fehler bei ${key}:`, error);
          errors.push(`${change.agentName} am ${change.date}`);
        }
      }

      if (errors.length > 0) {
        toast.error(`${errors.length} Änderungen konnten nicht gespeichert werden`);
        return false;
      }

      toast.success(`${successCount} Änderungen erfolgreich gespeichert`);
      clearChanges();
      onSaveSuccess();
      return true;
    } catch (error) {
      console.error('Fehler beim Speichern:', error);
      toast.error('Fehler beim Speichern der Änderungen');
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [pendingChanges, currentWeek, clearChanges, onSaveSuccess]);

  return {
    pendingChanges,
    hasUnsavedChanges,
    pendingChangesCount,
    addChange,
    removeChange,
    clearChanges,
    saveAllChanges,
    isSaving,
    getDisplayShift,
  };
}
