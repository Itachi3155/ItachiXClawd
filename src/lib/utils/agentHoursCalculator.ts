import { format, startOfMonth, endOfMonth, addMonths, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

interface CalculatedHours {
  totalPlannedHours: number;
  totalActualHours: number;
  plusMinusHours: number;
}

/**
 * Berechnet die gesamten Soll- und Ist-Stunden eines Agenten
 * basierend auf den von HR festgelegten Vertragsstunden (monthly_contract_hours).
 * 
 * Fuer jeden Monat seit Einstellungsdatum wird die RPC-Funktion
 * get_agent_monthly_contract_status aufgerufen, die Krank-/Urlaubstage
 * automatisch beruecksichtigt.
 */
export async function calculateAgentTotalHours(agentId: string): Promise<CalculatedHours> {
  // Einstellungsdatum holen
  const { data: userData } = await supabase
    .from('users')
    .select('employment_start_date')
    .eq('id', agentId)
    .single();

  const today = new Date();
  let startDate = userData?.employment_start_date
    ? parseISO(userData.employment_start_date)
    : null;

  // Fallback: 3 Monate zurueck
  if (!startDate) {
    startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 3);
  }

  // Monatsweise iterieren und RPC aufrufen
  let totalPlannedHours = 0;
  let totalActualHours = 0;

  let currentMonth = startOfMonth(startDate);
  const thisMonth = startOfMonth(today);

  while (currentMonth <= thisMonth) {
    const monthStart = format(currentMonth, 'yyyy-MM-dd');
    // Fuer den aktuellen Monat nur bis heute rechnen
    const monthEndDate = currentMonth.getTime() === thisMonth.getTime()
      ? today
      : endOfMonth(currentMonth);
    const monthEnd = format(monthEndDate, 'yyyy-MM-dd');

    const { data } = await supabase.rpc('get_agent_monthly_contract_status', {
      p_agent_id: agentId,
      p_start_date: monthStart,
      p_end_date: monthEnd,
    });

    if (data && data.length > 0) {
      const row = data[0];
      totalPlannedHours += row.adjusted_contract_hours || 0;
      totalActualHours += row.total_net_hours || 0;
    }

    currentMonth = addMonths(currentMonth, 1);
  }

  return {
    totalPlannedHours: Number(totalPlannedHours.toFixed(1)),
    totalActualHours: Number(totalActualHours.toFixed(1)),
    plusMinusHours: Number((totalActualHours - totalPlannedHours).toFixed(1))
  };
}
