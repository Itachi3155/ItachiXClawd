import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MONTHLY_VACATION_ACCRUAL = 20 / 12; // 1.6667 Tage pro Monat

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Starting monthly vacation accrual process...');
    
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    console.log(`Processing for month: ${currentMonth + 1}/${currentYear}`);
    
    // Fetch all working_hours entries
    const { data: workingHours, error: fetchError } = await supabase
      .from('working_hours')
      .select('id, agent_id, remaining_vacation_days, last_vacation_update');
    
    if (fetchError) {
      console.error('Error fetching working_hours:', fetchError);
      throw fetchError;
    }
    
    console.log(`Found ${workingHours?.length || 0} working_hours entries`);
    
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];
    
    for (const entry of workingHours || []) {
      try {
        // Check if already updated this month
        if (entry.last_vacation_update) {
          const lastUpdate = new Date(entry.last_vacation_update);
          if (lastUpdate.getMonth() === currentMonth && lastUpdate.getFullYear() === currentYear) {
            console.log(`Skipping agent ${entry.agent_id} - already updated this month`);
            skippedCount++;
            continue;
          }
        }
        
        // Calculate new vacation days
        const currentDays = entry.remaining_vacation_days || 0;
        const newDays = currentDays + MONTHLY_VACATION_ACCRUAL;
        
        console.log(`Updating agent ${entry.agent_id}: ${currentDays.toFixed(4)} -> ${newDays.toFixed(4)} days`);
        
        // Update the entry
        const { error: updateError } = await supabase
          .from('working_hours')
          .update({
            remaining_vacation_days: newDays,
            last_vacation_update: now.toISOString(),
            updated_at: now.toISOString()
          })
          .eq('id', entry.id);
        
        if (updateError) {
          console.error(`Error updating agent ${entry.agent_id}:`, updateError);
          errors.push(`Agent ${entry.agent_id}: ${updateError.message}`);
          continue;
        }
        
        updatedCount++;
        
        // Create notification for the agent
        const { error: notificationError } = await supabase
          .from('notifications')
          .insert({
            agent_id: entry.agent_id,
            title: 'Urlaubstage aktualisiert',
            message: `Ihre Urlaubstage wurden um ${MONTHLY_VACATION_ACCRUAL.toFixed(2)} Tage erhöht. Neuer Stand: ${newDays.toFixed(2)} Tage.`,
            type: 'vacation_accrual',
            created_by_name: 'System',
            created_by_role: 'system'
          });
        
        if (notificationError) {
          console.warn(`Warning: Could not create notification for agent ${entry.agent_id}:`, notificationError);
          // Don't fail the whole process for notification errors
        }
        
      } catch (entryError) {
        console.error(`Error processing agent ${entry.agent_id}:`, entryError);
        errors.push(`Agent ${entry.agent_id}: ${String(entryError)}`);
      }
    }
    
    const result = {
      success: true,
      timestamp: now.toISOString(),
      summary: {
        total: workingHours?.length || 0,
        updated: updatedCount,
        skipped: skippedCount,
        errors: errors.length
      },
      monthlyAccrual: MONTHLY_VACATION_ACCRUAL,
      errors: errors.length > 0 ? errors : undefined
    };
    
    console.log('Monthly vacation accrual completed:', JSON.stringify(result, null, 2));
    
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    
  } catch (error) {
    console.error('Fatal error in monthly-vacation-accrual:', error);
    
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message,
      timestamp: new Date().toISOString()
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
