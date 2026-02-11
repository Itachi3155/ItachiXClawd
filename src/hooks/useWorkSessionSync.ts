import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { WorkSession } from '@/types';

// Global state für Session-Synchronisation
let globalSession: WorkSession | null = null;
let listeners: ((session: WorkSession | null) => void)[] = [];

const notifyListeners = (session: WorkSession | null) => {
  globalSession = session;
  listeners.forEach(listener => listener(session));
};

export const useWorkSessionSync = () => {
  const { user } = useAuth();
  const [currentSession, setCurrentSession] = useState<WorkSession | null>(globalSession);

  // Listener registrieren
  useEffect(() => {
    const listener = (session: WorkSession | null) => {
      setCurrentSession(session);
    };
    
    listeners.push(listener);
    
    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  }, []);

  const fetchCurrentSession = useCallback(async () => {
    if (!user) {
      notifyListeners(null);
      return;
    }

    try {
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user.id)
        .single();

      if (userData) {
        const { data, error } = await supabase
          .rpc('get_current_work_session', { agent_user_id: userData.id });

        if (error) throw error;
        
        if (data && data.length > 0) {
          // Hole vollständige Session-Daten
          const { data: fullSession, error: sessionError } = await supabase
            .from('work_sessions')
            .select('*')
            .eq('id', data[0].id)
            .single();
          
          if (!sessionError && fullSession) {
            notifyListeners(fullSession as any);
          } else {
            notifyListeners(data[0] as any);
          }
        } else {
          notifyListeners(null);
        }
      }
    } catch (error) {
      console.error('Error fetching current session:', error);
      notifyListeners(null);
    }
  }, [user]);

  // Initial fetch
  useEffect(() => {
    if (user) {
      fetchCurrentSession();
    }
  }, [user, fetchCurrentSession]);

  const refreshSession = useCallback(() => {
    fetchCurrentSession();
  }, [fetchCurrentSession]);

  return {
    currentSession,
    refreshSession,
    fetchCurrentSession
  };
};