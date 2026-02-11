import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Verwende UTC+1 fuer Deutschland
    const now = new Date();
    const berlinOffset = 1 * 60 * 60 * 1000; // +1 Stunde in Millisekunden
    const berlinTime = new Date(now.getTime() + berlinOffset);
    
    const today = berlinTime.toISOString().split('T')[0];
    const currentHour = berlinTime.getUTCHours();
    const currentMinute = berlinTime.getUTCMinutes();
    const currentTimeStr = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`;

    console.log(`[auto-mark-absent] Running at ${today} ${currentTimeStr} (Berlin time)`);

    // 1. Hole alle Schichten fuer heute die bereits beendet sein sollten
    // Wir fuegen 30 Minuten Puffer hinzu
    const { data: shifts, error: shiftsError } = await supabaseAdmin
      .from('shift_overrides')
      .select(`
        agent_id,
        date,
        shift_start,
        shift_end,
        shift_type,
        created_by
      `)
      .eq('date', today)
      .lt('shift_end', currentTimeStr);

    if (shiftsError) {
      console.error('[auto-mark-absent] Error fetching shifts:', shiftsError);
      throw shiftsError;
    }

    console.log(`[auto-mark-absent] Found ${shifts?.length || 0} ended shifts for today`);

    let markedCount = 0;
    const errors: string[] = [];

    for (const shift of shifts || []) {
      try {
        // 2. Pruefe ob Session existiert
        const { data: existingSession } = await supabaseAdmin
          .from('work_sessions')
          .select('id')
          .eq('agent_id', shift.agent_id)
          .eq('date', shift.date)
          .maybeSingle();

        if (existingSession) {
          console.log(`[auto-mark-absent] Session exists for agent ${shift.agent_id} on ${shift.date}`);
          continue;
        }

        // 3. Pruefe ob bereits als Abwesenheit markiert
        const { data: existingAbsence } = await supabaseAdmin
          .from('absences')
          .select('id')
          .eq('user_id', shift.agent_id)
          .eq('start_date', shift.date)
          .maybeSingle();

        if (existingAbsence) {
          console.log(`[auto-mark-absent] Absence already exists for agent ${shift.agent_id} on ${shift.date}`);
          continue;
        }

        // 4. Pruefe ob als krank markiert
        const { data: existingSick } = await supabaseAdmin
          .from('sick_days')
          .select('id')
          .eq('agent_id', shift.agent_id)
          .eq('date', shift.date)
          .maybeSingle();

        if (existingSick) {
          console.log(`[auto-mark-absent] Sick day exists for agent ${shift.agent_id} on ${shift.date}`);
          continue;
        }

        // 5. Pruefe ob im Urlaub
        const { data: existingVacation } = await supabaseAdmin
          .from('vacations')
          .select('id')
          .eq('agent_id', shift.agent_id)
          .lte('start_date', shift.date)
          .gte('end_date', shift.date)
          .eq('status', 'approved')
          .maybeSingle();

        if (existingVacation) {
          console.log(`[auto-mark-absent] Vacation exists for agent ${shift.agent_id} on ${shift.date}`);
          continue;
        }

        // 6. Hole das Projekt des Agenten
        const { data: projectAgent } = await supabaseAdmin
          .from('project_agents')
          .select('project_id')
          .eq('agent_id', shift.agent_id)
          .limit(1)
          .maybeSingle();

        if (!projectAgent) {
          console.warn(`[auto-mark-absent] No project found for agent ${shift.agent_id}`);
          continue;
        }

        // 7. Erstelle Phantom-Session mit Status 'absent_no_show'
        // Berechne geplante Stunden aus Schichtzeiten
        const [startH, startM] = shift.shift_start.split(':').map(Number);
        const [endH, endM] = shift.shift_end.split(':').map(Number);
        const plannedMinutes = (endH * 60 + endM) - (startH * 60 + startM);
        const plannedHours = Math.max(0, plannedMinutes / 60);

        const { error: insertError } = await supabaseAdmin
          .from('work_sessions')
          .insert({
            agent_id: shift.agent_id,
            project_id: projectAgent.project_id,
            date: shift.date,
            start_time: null,
            end_time: null,
            status: 'absent_no_show',
            planned_hours: plannedHours,
            net_hours: 0,
            gross_hours: 0,
            delta_hours: -plannedHours,
            pause_small_total_minutes: 0,
            pause_large_total_minutes: 0,
          });

        if (insertError) {
          console.error(`[auto-mark-absent] Error creating no-show session for agent ${shift.agent_id}:`, insertError);
          errors.push(`Agent ${shift.agent_id}: ${insertError.message}`);
          continue;
        }

        console.log(`[auto-mark-absent] Created no-show session for agent ${shift.agent_id} on ${shift.date} (${plannedHours.toFixed(1)}h)`);
        markedCount++;

      } catch (agentError) {
        console.error(`[auto-mark-absent] Error processing agent ${shift.agent_id}:`, agentError);
        errors.push(`Agent ${shift.agent_id}: ${String(agentError)}`);
      }
    }

    const response = {
      success: true,
      date: today,
      time: currentTimeStr,
      shiftsChecked: shifts?.length || 0,
      markedAsAbsent: markedCount,
      errors: errors.length > 0 ? errors : undefined,
    };

    console.log('[auto-mark-absent] Completed:', response);

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error) {
    console.error('[auto-mark-absent] Fatal error:', error);
    return new Response(JSON.stringify({ 
      success: false, 
      error: String(error) 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
