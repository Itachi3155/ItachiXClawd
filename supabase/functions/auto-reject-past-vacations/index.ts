import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Starting auto-reject past vacation requests process...');
    
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const now = new Date();
    const today = now.toISOString().split('T')[0]; // YYYY-MM-DD format
    
    console.log(`Processing vacation requests with end_date before: ${today}`);
    
    // Find all pending vacation requests where end_date is in the past
    const { data: pastRequests, error: fetchError } = await supabase
      .from('vacations')
      .select('id, agent_id, start_date, end_date')
      .eq('status', 'requested')
      .lt('end_date', today);
    
    if (fetchError) {
      console.error('Error fetching past vacation requests:', fetchError);
      throw fetchError;
    }
    
    console.log(`Found ${pastRequests?.length || 0} past pending vacation requests`);
    
    let rejectedCount = 0;
    const errors: string[] = [];
    
    for (const request of pastRequests || []) {
      try {
        console.log(`Auto-rejecting vacation request ${request.id} (${request.start_date} - ${request.end_date})`);
        
        // Update the status to rejected
        const { error: updateError } = await supabase
          .from('vacations')
          .update({
            status: 'rejected',
            wmf_feedback: 'Automatisch abgelehnt: Der Urlaubszeitraum liegt in der Vergangenheit.',
            updated_at: now.toISOString()
          })
          .eq('id', request.id);
        
        if (updateError) {
          console.error(`Error rejecting request ${request.id}:`, updateError);
          errors.push(`Request ${request.id}: ${updateError.message}`);
          continue;
        }
        
        rejectedCount++;
        
        // Create notification for the agent
        const { error: notificationError } = await supabase
          .from('notifications')
          .insert({
            agent_id: request.agent_id,
            title: 'Urlaubsantrag automatisch abgelehnt',
            message: `Ihr Urlaubsantrag vom ${request.start_date} bis ${request.end_date} wurde automatisch abgelehnt, da der Zeitraum bereits in der Vergangenheit liegt.`,
            type: 'vacation_rejected',
            created_by_name: 'System',
            created_by_role: 'system'
          });
        
        if (notificationError) {
          console.warn(`Warning: Could not create notification for agent ${request.agent_id}:`, notificationError);
        }
        
      } catch (entryError) {
        console.error(`Error processing request ${request.id}:`, entryError);
        errors.push(`Request ${request.id}: ${String(entryError)}`);
      }
    }
    
    const result = {
      success: true,
      timestamp: now.toISOString(),
      summary: {
        total: pastRequests?.length || 0,
        rejected: rejectedCount,
        errors: errors.length
      },
      errors: errors.length > 0 ? errors : undefined
    };
    
    console.log('Auto-reject past vacations completed:', JSON.stringify(result, null, 2));
    
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    
  } catch (error) {
    console.error('Fatal error in auto-reject-past-vacations:', error);
    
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
