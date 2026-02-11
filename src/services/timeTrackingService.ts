import { supabase } from '@/integrations/supabase/client';

export interface PauseHistoryEntry {
  pause_type: 'klein' | 'gross';
  pause_number: number;
  start_time: string;
  end_time?: string;
  duration_seconds?: number;
  duration_display: string;
  is_active: boolean;
}

export interface WorkSessionWithPauses {
  agent_id: string;
  agent_name: string;
  session_id: string;
  session_status: string;
  start_time: string | null;
  end_time: string | null;
  gross_hours: number;
  net_hours: number;
  planned_hours: number;
  delta_hours: number;
  small_pauses: any[];
  large_pauses: any[];
  pause_small_total_minutes: number;
  pause_large_total_minutes: number;
  current_pause_start: string | null;
}

export interface WMFLiveStatusEntry {
  agent_id: string;
  agent_name: string;
  shift_type: string;
  shift_start: string | null;
  shift_end: string | null;
  planned_hours: number;
  session_id: string | null;
  status: string;
  start_time: string | null;
  end_time: string | null;
  gross_hours: number;
  net_hours: number;
  delta_hours: number;
  is_sick: boolean;
  small_pauses: any[];
  large_pauses: any[];
  pause_small_total_minutes: number;
  pause_large_total_minutes: number;
  current_pause_start: string | null;
}

export interface OvertimeAlert {
  agent_id: string;
  agent_name: string;
  hours_worked: number;
  planned_hours: number;
  overtime_hours: number;
  status: 'warning' | 'critical' | 'auto_logout_soon';
  shift_end_time: string;
}

export const timeTrackingService = {
  async getOvertimeAlerts(projectId: string, date: Date = new Date()): Promise<OvertimeAlert[]> {
    const dateStr = date.toISOString().split('T')[0];
    
    const { data, error } = await supabase.rpc('get_wmf_live_status', {
      p_project_id: projectId,
      p_date: dateStr
    });
    
    if (error) {
      console.error('Error fetching overtime alerts:', error);
      return [];
    }

    const now = new Date();
    const alerts: OvertimeAlert[] = [];

    for (const agent of (data || [])) {
      if (!agent.start_time || agent.status === 'logged_out') continue;

      const startTime = new Date(agent.start_time);
      const hoursWorked = (now.getTime() - startTime.getTime()) / (1000 * 60 * 60);
      const plannedHours = agent.planned_hours || 8;
      const shiftEndTime = new Date(startTime.getTime() + plannedHours * 60 * 60 * 1000);
      const overtimeHours = (now.getTime() - shiftEndTime.getTime()) / (1000 * 60 * 60);

      if (overtimeHours >= 2) {
        let status: 'warning' | 'critical' | 'auto_logout_soon' = 'warning';
        
        if (hoursWorked >= 11.5) {
          status = 'auto_logout_soon';
        } else if (overtimeHours >= 3.5) {
          status = 'critical';
        }

        alerts.push({
          agent_id: agent.agent_id,
          agent_name: agent.agent_name,
          hours_worked: parseFloat(hoursWorked.toFixed(2)),
          planned_hours: plannedHours,
          overtime_hours: parseFloat(overtimeHours.toFixed(2)),
          status,
          shift_end_time: shiftEndTime.toISOString()
        });
      }
    }

    alerts.sort((a, b) => {
      const statusOrder = { 'auto_logout_soon': 0, 'critical': 1, 'warning': 2 };
      return statusOrder[a.status] - statusOrder[b.status];
    });

    return alerts;
  },

  async getPauseHistory(sessionId: string): Promise<PauseHistoryEntry[]> {
    const { data, error } = await supabase.rpc('get_pause_history', {
      p_session_id: sessionId
    });
    
    if (error) {
      console.error('Error fetching pause history:', error);
      return [];
    }

    return (data || []) as PauseHistoryEntry[];
  },

  async getTeamSessionsToday(): Promise<WorkSessionWithPauses[]> {
    const { data, error } = await supabase.rpc('get_team_sessions_today');
    
    if (error) {
      console.error('Error fetching team sessions:', error);
      return [];
    }

    return (data || []).map(d => ({ ...d, session_status: d.status })) as WorkSessionWithPauses[];
  },

  async getWMFLiveStatus(projectId: string, date?: Date): Promise<WMFLiveStatusEntry[]> {
    const dateStr = date ? date.toISOString().split('T')[0] : undefined;
    
    const { data, error } = await supabase.rpc('get_wmf_live_status', {
      p_project_id: projectId,
      p_date: dateStr
    });
    
    if (error) {
      console.error('Error fetching WMF live status:', error);
      return [];
    }

    return (data || []) as WMFLiveStatusEntry[];
  },

  async getCurrentSession(agentId: string) {
    const { data, error } = await supabase.rpc('get_current_work_session', {
      agent_user_id: agentId
    });

    if (error) {
      console.error('Error fetching current session:', error);
      return null;
    }

    return data?.[0] || null;
  },

  async updateWorkSession(
    sessionId: string,
    updates: {
      start_time?: string;
      end_time?: string | null;
      status?: string;
      pause_small_total_minutes?: number;
      pause_large_total_minutes?: number;
    },
    reason: string,
    modifiedById: string
  ): Promise<void> {
    const { data: oldSession, error: fetchError } = await supabase
      .from('work_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    if (fetchError || !oldSession) {
      throw new Error('Session nicht gefunden');
    }

    if (updates.start_time && updates.end_time) {
      const startTime = new Date(updates.start_time);
      const endTime = new Date(updates.end_time);
      if (endTime <= startTime) {
        throw new Error('End-Zeit muss nach Start-Zeit liegen');
      }
    }

    const { error: updateError } = await supabase
      .from('work_sessions')
      .update(updates)
      .eq('id', sessionId);

    if (updateError) {
      throw updateError;
    }

    // ✅ Der Trigger 'update_work_session_hours' ruft calculate_work_hours() automatisch auf
    // Kein manueller RPC-Aufruf nötig - verhindert "tuple already modified" Fehler

    // Use RPC function for secure audit logging - prevents unauthorized inserts
    const { error: auditError } = await supabase.rpc('log_work_correction', {
      p_session_id: sessionId,
      p_teamleader_id: modifiedById,
      p_old_values: oldSession,
      p_new_values: { ...oldSession, ...updates, reason },
      p_action_type: 'update'
    });

    if (auditError) {
      console.error('Error creating audit log:', auditError);
    }
  }
};

export function formatSeconds(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatTimestamp(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export function calculateLiveDuration(startTime: string): number {
  const start = new Date(startTime);
  const now = new Date();
  return Math.floor((now.getTime() - start.getTime()) / 1000);
}
