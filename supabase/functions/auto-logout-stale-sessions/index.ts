import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface SessionData {
  id: string;
  agent_id: string;
  start_time: string;
  status: string;
  date: string;
  planned_hours: number | null;
  project_id: string;
}

interface AgentData {
  id: string;
  name: string;
  email: string;
}

interface TeamleaderData {
  teamleader_id: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('🔍 Starting shift-based auto-logout check...');
    console.log('🔑 Using Service Role Key:', !!Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    const now = new Date();
    const nowISO = now.toISOString();
    
    console.log(`⏰ Current time: ${nowISO}`);

    // Finde alle aktiven Sessions mit Debug-Logs
    // WICHTIG: Alle Status-Varianten berücksichtigen (working, logged_in, pause_small, pause_large, etc.)
    const { data: activeSessions, error: fetchError, count } = await supabaseAdmin
      .from('work_sessions')
      .select('id, agent_id, start_time, status, date, planned_hours, project_id', { count: 'exact' })
      .in('status', ['working', 'logged_in', 'pause_small', 'paused_small', 'small_pause', 'pause_large', 'paused_large', 'large_pause'])
      .is('end_time', null);
    
    console.log('📊 Query Results:');
    console.log('  - Total count:', count);
    console.log('  - Fetched sessions:', activeSessions?.length || 0);
    console.log('  - Fetch error:', fetchError);
    console.log('  - Status filter:', ['working', 'logged_in', 'pause_small', 'paused_small', 'small_pause', 'pause_large', 'paused_large', 'large_pause']);

    if (fetchError) {
      console.error('❌ Error fetching active sessions:', fetchError);
      throw fetchError;
    }

    if (!activeSessions || activeSessions.length === 0) {
      console.log('⚠️ No active sessions found');
      console.log('   This might be due to:');
      console.log('   1. No sessions with active status (working, pause_small, pause_large, etc.)');
      console.log('   2. All sessions have end_time set');
      console.log('   3. RLS policy issues (unlikely with service role)');
      
      // Test query to check total sessions
      const { count: totalCount } = await supabaseAdmin
        .from('work_sessions')
        .select('*', { count: 'exact', head: true });
      console.log('   Total work_sessions in DB:', totalCount);
      
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'No active sessions found',
          warnings_sent: 0,
          auto_logouts: 0,
          debug: {
            totalSessionsInDB: totalCount,
            activeSessionsFound: 0
          }
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }

    console.log(`📊 Found ${activeSessions.length} active session(s)`);
    console.log('📝 Session details:', activeSessions.map(s => ({
      id: s.id.substring(0, 8),
      agent_id: s.agent_id.substring(0, 8),
      status: s.status,
      start_time: s.start_time,
      date: s.date
    })));

    let warningsSent = 0;
    let autoLogouts = 0;
    const details: any[] = [];

    // Hole alle Agenten-Daten auf einmal
    const agentIds = [...new Set(activeSessions.map(s => s.agent_id))];
    const { data: agents } = await supabaseAdmin
      .from('users')
      .select('id, name, email')
      .in('id', agentIds);

    const agentMap = new Map(agents?.map(a => [a.id, a]) || []);

    for (const session of activeSessions as SessionData[]) {
      const startTime = new Date(session.start_time);
      const hoursWorked = (now.getTime() - startTime.getTime()) / (1000 * 60 * 60);
      const agent = agentMap.get(session.agent_id);
      
      // **ABSOLUTE 12-STUNDEN-GRENZE** (Brutto-Zeit)
      if (hoursWorked >= 12) {
        console.log(`
          🚨 ABSOLUTE LIMIT REACHED:
          - Agent: ${agent?.name || 'Unknown'} (${agent?.email || 'N/A'})
          - Hours worked: ${hoursWorked.toFixed(2)}h
          - Action: Auto-logout NOW
        `);

        // Auto-Logout durchführen
        const { error: updateError } = await supabaseAdmin
          .from('work_sessions')
          .update({
            end_time: nowISO,
            status: 'finished'
          })
          .eq('id', session.id);

        if (updateError) {
          console.error('❌ Error updating session:', updateError);
          continue;
        }

        // Benachrichtigung an Agent
        await createNotification(supabaseAdmin, {
          agent_id: session.agent_id,
          type: 'auto_logout_executed',
          title: 'Automatisch ausgestempelt',
          message: `Du wurdest nach 12 Stunden Arbeitszeit automatisch ausgestempelt (gesetzliche Höchstgrenze). Deine Arbeitszeit wurde erfasst.`,
          created_by_name: 'System',
          created_by_role: 'SYSTEM'
        });

        // Benachrichtigung an Teamleiter
        const { data: teamleaderData } = await supabaseAdmin
          .from('project_teamleaders')
          .select('teamleader_id')
          .eq('project_id', session.project_id)
          .single();

        if (teamleaderData) {
          await createNotification(supabaseAdmin, {
            agent_id: teamleaderData.teamleader_id,
            type: 'teamleader_overtime_alert',
            title: 'Agent automatisch ausgestempelt',
            message: `${agent?.name || 'Unbekannter Agent'} wurde nach 12 Stunden Arbeitszeit automatisch ausgestempelt (Höchstgrenze erreicht).`,
            created_by_name: 'System',
            created_by_role: 'SYSTEM'
          });
        }

        autoLogouts++;
        details.push({
          agent: agent?.name || 'Unknown',
          action: 'auto_logout',
          reason: 'absolute_12h_limit',
          hours_worked: parseFloat(hoursWorked.toFixed(2)),
          planned_hours: session.planned_hours || 8
        });

        continue; // Keine weitere Prüfung nötig
      }

      // **SCHICHTBASIERTE PRÜFUNG**
      const plannedHours = session.planned_hours || 8; // Fallback auf 8h
      const shiftEndTime = new Date(startTime.getTime() + plannedHours * 60 * 60 * 1000);
      const hoursAfterShiftEnd = (now.getTime() - shiftEndTime.getTime()) / (1000 * 60 * 60);

      // **WARNUNG: Schichtende + 2 Stunden**
      if (hoursAfterShiftEnd >= 2 && hoursAfterShiftEnd < 4) {
        // Prüfe, ob Warnung bereits gesendet wurde
        const { data: existingWarning } = await supabaseAdmin
          .from('auto_logout_warnings')
          .select('id')
          .eq('session_id', session.id)
          .eq('warning_type', 'shift_overtime')
          .maybeSingle();

        if (!existingWarning) {
          console.log(`
            ⚠️  SHIFT OVERTIME WARNING:
            - Agent: ${agent?.name || 'Unknown'}
            - Planned hours: ${plannedHours}h
            - Hours worked: ${hoursWorked.toFixed(2)}h
            - Overtime: +${hoursAfterShiftEnd.toFixed(1)}h
            - Action: Send warning
          `);

          // Warnung speichern
          await supabaseAdmin
            .from('auto_logout_warnings')
            .insert({
              session_id: session.id,
              warning_type: 'shift_overtime'
            });

          // Benachrichtigung an Agent
          await createNotification(supabaseAdmin, {
            agent_id: session.agent_id,
            type: 'overtime_warning',
            title: 'Überstunden-Hinweis',
            message: `Du arbeitest bereits ${hoursAfterShiftEnd.toFixed(1)} Stunden länger als geplant (${plannedHours}h Schicht). Automatischer Logout erfolgt in ${(4 - hoursAfterShiftEnd).toFixed(1)} Stunden, falls du nicht vorher ausstempelst.`,
            created_by_name: 'System',
            created_by_role: 'SYSTEM'
          });

          warningsSent++;
          details.push({
            agent: agent?.name || 'Unknown',
            action: 'warning_sent',
            reason: 'shift_overtime_2h',
            hours_worked: parseFloat(hoursWorked.toFixed(2)),
            planned_hours: plannedHours
          });
        }
      }

      // **AUTO-LOGOUT: Schichtende + 4 Stunden**
      if (hoursAfterShiftEnd >= 4) {
        console.log(`
          🔒 SHIFT OVERTIME AUTO-LOGOUT:
          - Agent: ${agent?.name || 'Unknown'}
          - Planned hours: ${plannedHours}h
          - Hours worked: ${hoursWorked.toFixed(2)}h
          - Overtime: +${hoursAfterShiftEnd.toFixed(1)}h
          - Action: Auto-logout NOW
        `);

        // Auto-Logout durchführen
        const { error: updateError } = await supabaseAdmin
          .from('work_sessions')
          .update({
            end_time: nowISO,
            status: 'finished'
          })
          .eq('id', session.id);

        if (updateError) {
          console.error('❌ Error updating session:', updateError);
          continue;
        }

        // Benachrichtigung an Agent
        await createNotification(supabaseAdmin, {
          agent_id: session.agent_id,
          type: 'auto_logout_executed',
          title: 'Automatisch ausgestempelt',
          message: `Du wurdest nach ${hoursAfterShiftEnd.toFixed(1)} Stunden Überstunden automatisch ausgestempelt (${plannedHours}h geplant). Deine Arbeitszeit wurde erfasst.`,
          created_by_name: 'System',
          created_by_role: 'SYSTEM'
        });

        // Benachrichtigung an Teamleiter
        const { data: teamleaderData } = await supabaseAdmin
          .from('project_teamleaders')
          .select('teamleader_id')
          .eq('project_id', session.project_id)
          .single();

        if (teamleaderData) {
          await createNotification(supabaseAdmin, {
            agent_id: teamleaderData.teamleader_id,
            type: 'teamleader_overtime_alert',
            title: 'Agent mit Überstunden ausgestempelt',
            message: `${agent?.name || 'Unbekannter Agent'} wurde nach ${hoursWorked.toFixed(1)} Stunden automatisch ausgestempelt (${plannedHours}h geplant, +${hoursAfterShiftEnd.toFixed(1)}h Überstunden).`,
            created_by_name: 'System',
            created_by_role: 'SYSTEM'
          });
        }

        autoLogouts++;
        details.push({
          agent: agent?.name || 'Unknown',
          action: 'auto_logout',
          reason: 'shift_overtime_4h',
          hours_worked: parseFloat(hoursWorked.toFixed(2)),
          planned_hours: plannedHours
        });
      }
    }

    console.log(`✅ Processing complete: ${warningsSent} warning(s), ${autoLogouts} auto-logout(s)`);

    return new Response(
      JSON.stringify({ 
        success: true,
        message: `Processed ${activeSessions.length} session(s): ${warningsSent} warning(s) sent, ${autoLogouts} auto-logout(s) executed`,
        warnings_sent: warningsSent,
        auto_logouts: autoLogouts,
        details
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error('❌ Error in auto-logout function:', error);
    return new Response(
      JSON.stringify({ 
        error: error.message || 'Failed to process auto-logout',
        success: false
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      }
    );
  }
});

async function createNotification(
  supabase: any,
  data: {
    agent_id: string;
    type: string;
    title: string;
    message: string;
    created_by_name: string;
    created_by_role: string;
  }
) {
  const { error } = await supabase
    .from('notifications')
    .insert({
      agent_id: data.agent_id,
      type: data.type,
      title: data.title,
      message: data.message,
      created_by_name: data.created_by_name,
      created_by_role: data.created_by_role,
      read: false
    });

  if (error) {
    console.error('❌ Error creating notification:', error);
  }
}
