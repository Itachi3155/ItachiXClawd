import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { WorkSession } from '@/types';
import { useToast } from '@/hooks/use-toast';

export function useWorkSessions(agentId?: string, dateRange?: { start: string; end: string }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [currentSession, setCurrentSession] = useState<WorkSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchSessions();
      if (!agentId) {
        fetchCurrentSession();
      }
    }
  }, [user, agentId, dateRange]);

  // Automatische Aktualisierung alle 30 Sekunden für Live-Updates (optimiert von 10s)
  useEffect(() => {
    if (!user || agentId) return;

    const refreshInterval = setInterval(() => {
      fetchCurrentSession();
    }, 30000);

    return () => clearInterval(refreshInterval);
  }, [user, agentId]);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('work_sessions')
        .select('*')
        .order('date', { ascending: false });

      if (agentId) {
        query = query.eq('agent_id', agentId);
      } else {
        // Get current user's agent ID
        const { data: userData } = await supabase
          .from('users')
          .select('id')
          .eq('auth_user_id', user!.id)
          .single();
        
        if (userData) {
          query = query.eq('agent_id', userData.id);
        }
      }

      if (dateRange) {
        query = query
          .gte('date', dateRange.start)
          .lte('date', dateRange.end);
      }

      const { data, error } = await query;

      if (error) throw error;
      setSessions((data || []) as any as WorkSession[]);
    } catch (error) {
      console.error('Error fetching work sessions:', error);
      toast({
        title: 'Fehler',
        description: 'Arbeitssitzungen konnten nicht geladen werden.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchCurrentSession = async () => {
    try {
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user!.id)
        .single();

      if (userData) {
        const { data, error } = await supabase
          .rpc('get_current_work_session', { agent_user_id: userData.id });

        if (error) throw error;
        
        if (data && data.length > 0) {
          setCurrentSession(data[0] as any);
        } else {
          setCurrentSession(null);
        }
      }
    } catch (error) {
      console.error('Error fetching current session:', error);
    }
  };

  const createSession = async (projectId: string) => {
    try {
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user!.id)
        .single();

      if (!userData) throw new Error('User not found');

      const { data, error } = await supabase
        .from('work_sessions')
        .insert({
          agent_id: userData.id,
          project_id: projectId,
          status: 'logged_in',
          start_time: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;

      setCurrentSession(data as any as WorkSession);
      await fetchSessions();
      
      toast({
        title: 'Erfolgreich eingestempelt',
        description: 'Arbeitszeit wurde gestartet.',
      });

      return data;
    } catch (error) {
      console.error('Error creating session:', error);
      toast({
        title: 'Fehler',
        description: 'Einstempeln fehlgeschlagen.',
        variant: 'destructive',
      });
      throw error;
    }
  };

  const updateSession = async (sessionId: string, updates: Partial<WorkSession>) => {
    try {
      console.log('===== UPDATE SESSION =====');
      console.log('Session ID:', sessionId);
      console.log('Updates to send:', JSON.stringify(updates, null, 2));
      
      const { data, error } = await supabase
        .from('work_sessions')
        .update(updates as any)
        .eq('id', sessionId)
        .select()
        .single();

      if (error) {
        console.error('Update error:', error);
        throw error;
      }

      console.log('Data returned from DB:', JSON.stringify(data, null, 2));
      console.log('small_pauses in DB:', data.small_pauses);
      console.log('large_pauses in DB:', data.large_pauses);
      console.log('current_pause_start in DB:', data.current_pause_start);
      console.log('status in DB:', data.status);
      console.log('===== END UPDATE SESSION =====');

      setCurrentSession(data as any as WorkSession);
      await fetchSessions();

      return data;
    } catch (error) {
      console.error('Error updating session:', error);
      toast({
        title: 'Fehler',
        description: 'Session konnte nicht aktualisiert werden.',
        variant: 'destructive',
      });
      throw error;
    }
  };

  const finishSession = async (sessionId: string) => {
    try {
      const { data, error } = await supabase
        .from('work_sessions')
        .update({
          end_time: new Date().toISOString(),
          status: 'finished',
        })
        .eq('id', sessionId)
        .select()
        .single();

      if (error) throw error;

      setCurrentSession(null);
      await fetchSessions();
      
      toast({
        title: 'Erfolgreich ausgestempelt',
        description: 'Arbeitszeit wurde beendet.',
      });

      return data;
    } catch (error) {
      console.error('Error finishing session:', error);
      toast({
        title: 'Fehler',
        description: 'Ausstempeln fehlgeschlagen.',
        variant: 'destructive',
      });
      throw error;
    }
  };

  return {
    sessions,
    currentSession,
    loading,
    fetchSessions,
    fetchCurrentSession,
    createSession,
    updateSession,
    finishSession,
  };
}