import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    const results = {
      deletedNotifications: 0,
      deletedCorrections: 0,
      errors: [] as string[],
    };

    // 1. Delete read notifications older than 30 days
    try {
      const { data: deletedNotifications, error: notifError } = await supabase
        .from('notifications')
        .delete()
        .eq('read', true)
        .lt('created_at', thirtyDaysAgo.toISOString())
        .select('id');

      if (notifError) {
        results.errors.push(`Notifications error: ${notifError.message}`);
      } else {
        results.deletedNotifications = deletedNotifications?.length || 0;
      }
    } catch (e) {
      results.errors.push(`Notifications exception: ${e.message}`);
    }

    // 2. Delete work_corrections older than 90 days
    try {
      const { data: deletedCorrections, error: corrError } = await supabase
        .from('work_corrections')
        .delete()
        .lt('created_at', ninetyDaysAgo.toISOString())
        .select('id');

      if (corrError) {
        results.errors.push(`Corrections error: ${corrError.message}`);
      } else {
        results.deletedCorrections = deletedCorrections?.length || 0;
      }
    } catch (e) {
      results.errors.push(`Corrections exception: ${e.message}`);
    }

    console.log('Cleanup completed:', results);

    return new Response(
      JSON.stringify({
        success: true,
        timestamp: now.toISOString(),
        results,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('Cleanup error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message 
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
