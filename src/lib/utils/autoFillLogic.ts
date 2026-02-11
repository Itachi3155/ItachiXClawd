import { supabase } from '@/integrations/supabase/client';
import { format, addDays } from 'date-fns';
import { mapShiftNameToDbType } from './shiftAssignmentUtils';

/**
 * Fisher-Yates Shuffle Algorithm
 * Erstellt eine zufällige Permutation eines Arrays
 */
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

interface SaturdayShiftAssignment {
  shiftName: string;
  count: number;
}

interface SaturdayConfig {
  saturdayShifts: SaturdayShiftAssignment[];
  sixDayWorkers: number;
  fiveDayWorkers: number;
}

interface AgentCounts {
  weekdayShifts: Record<string, number>;
  saturdayConfig: SaturdayConfig;
}

interface ShiftTemplate {
  id: string;
  name: string;
  template_data: any;
}

export async function executeAutoFill(
  projectId: string,
  weekStart: Date,
  agentCounts: AgentCounts,
  selectedTemplateId: string,
  templates: ShiftTemplate[],
  currentUserId: string,
  onProgress: (progress: number) => void
) {
  const schedulesToInsert: any[] = [];
  const overridesToInsert: any[] = [];
  const weekStartStr = format(weekStart, 'yyyy-MM-dd');
  
  // Alle Tage der Woche berechnen (Mo-So) für vollständige Override-Löschung
  const weekDates = Array.from({ length: 7 }, (_, i) => 
    format(addDays(weekStart, i), 'yyyy-MM-dd')
  );
  const saturdayDate = weekDates[5]; // Samstag ist Index 5

  // Get all agents
  const { data: projectAgents } = await supabase
    .from('project_agents')
    .select(`
      agent_id,
      users!inner (
        id,
        name
      )
    `)
    .eq('project_id', projectId);

  if (!projectAgents || projectAgents.length === 0) {
    throw new Error('Keine Agenten im Projekt gefunden');
  }

  const allAgentIdsOriginal = projectAgents.map((pa: any) => pa.users.id);
  const allAgentIds = shuffleArray(allAgentIdsOriginal);
  
  console.log('🔀 Agenten wurden zufällig gemischt für faire Verteilung');

  // Get selected template
  const selectedTemplate = templates.find(t => t.id === selectedTemplateId);
  if (!selectedTemplate?.template_data?.shifts) {
    throw new Error('Template nicht gefunden');
  }

  const shifts = selectedTemplate.template_data.shifts;

  // Build shift type arrays from weekdayShifts (all agents including Saturday workers)
  const allWeekdayShiftTypes: string[] = [];
  Object.entries(agentCounts.weekdayShifts).forEach(([shiftName, count]) => {
    for (let i = 0; i < count; i++) {
      allWeekdayShiftTypes.push(shiftName);
    }
  });

  // Calculate total Saturday workers needed
  const totalSaturdayWorkers = agentCounts.saturdayConfig.sixDayWorkers + agentCounts.saturdayConfig.fiveDayWorkers;
  
  const regularWorkerCount = allWeekdayShiftTypes.length - totalSaturdayWorkers;
  const regularWorkers = allAgentIds.slice(0, regularWorkerCount);
  
  // Assign weekday shifts to regular workers (Mo-Fr only, no Saturday)
  const regularShiftTypes = allWeekdayShiftTypes.slice(0, regularWorkerCount);

  onProgress(20);
  
  // Assign weekday shifts to Saturday workers from the remaining pool
  const saturdayWorkerWeekdayShifts = allWeekdayShiftTypes.slice(regularWorkerCount);
  
  // Split Saturday workers into 6-day and 5-day groups
  const saturdayWorkers6Day = allAgentIds.slice(
    regularWorkerCount,
    regularWorkerCount + agentCounts.saturdayConfig.sixDayWorkers
  );
  
  const saturdayWorkers5Day = allAgentIds.slice(
    regularWorkerCount + agentCounts.saturdayConfig.sixDayWorkers,
    regularWorkerCount + totalSaturdayWorkers
  );

  // Build Saturday shift assignments (for Saturday itself)
  const saturdayShiftAssignmentsOriginal: string[] = [];
  agentCounts.saturdayConfig.saturdayShifts.forEach(({ shiftName, count }) => {
    for (let i = 0; i < count; i++) {
      saturdayShiftAssignmentsOriginal.push(shiftName);
    }
  });

  // Samstagsschichten unabhängig shufflen
  const saturdayShiftAssignments = shuffleArray(saturdayShiftAssignmentsOriginal);
  
  console.log('🔀 Samstagsschichten wurden zufällig verteilt (unabhängig von Wochenschichten)');
  console.log('📊 Verteilung:', {
    totalAgents: allAgentIds.length,
    regularWorkers: regularWorkerCount,
    saturdayWorkers6Day: saturdayWorkers6Day.length,
    saturdayWorkers5Day: saturdayWorkers5Day.length,
    saturdayShiftTypes: saturdayShiftAssignments,
  });


  onProgress(40);

  // Create schedules for regular workers (Mo-Fr)
  regularWorkers.forEach((agentId, index) => {
    const shiftTypeName = regularShiftTypes[index];
    const shift = shifts.find((s: any) => s.name === shiftTypeName);
    
    if (shift) {
      schedulesToInsert.push({
        agent_id: agentId,
        week_start: weekStartStr,
        shift_type: mapShiftNameToDbType(shiftTypeName),
        shift_start: shift.start_time,
        shift_end: shift.end_time,
        break_start: '00:00:00',
        break_end: '00:00:00',
        day_off: 6,
        work_days: [1, 2, 3, 4, 5],
        created_by: currentUserId,
      });
    } else {
      console.warn(`⚠️ Schicht "${shiftTypeName}" nicht im Template gefunden!`);
    }
  });

  // Create schedules for 6-day workers (Mo-Sa, Sunday off)
  saturdayWorkers6Day.forEach((agentId, i) => {
    const weekdayShiftTypeName = saturdayWorkerWeekdayShifts[i];
    const saturdayShiftTypeName = saturdayShiftAssignments[i];
    
    const weekdayShift = shifts.find((s: any) => s.name === weekdayShiftTypeName);
    const saturdayShift = shifts.find((s: any) => s.name === saturdayShiftTypeName);

    if (weekdayShift && saturdayShift) {
      schedulesToInsert.push({
        agent_id: agentId,
        week_start: weekStartStr,
        shift_type: mapShiftNameToDbType(weekdayShiftTypeName),
        shift_start: weekdayShift.start_time,
        shift_end: weekdayShift.end_time,
        break_start: '00:00:00',
        break_end: '00:00:00',
        day_off: 7,
        work_days: [1, 2, 3, 4, 5, 6],
        created_by: currentUserId,
      });

      // Create override for Saturday with Saturday shift
      overridesToInsert.push({
        agent_id: agentId,
        date: saturdayDate,
        shift_type: mapShiftNameToDbType(saturdayShiftTypeName),
        shift_start: saturdayShift.start_time,
        shift_end: saturdayShift.end_time,
        break_start: '00:00:00',
        break_end: '00:00:00',
        created_by: currentUserId,
      });
    } else {
      console.warn(`⚠️ Wochenschicht "${weekdayShiftTypeName}" oder Samstagsschicht "${saturdayShiftTypeName}" nicht gefunden!`);
    }
  });

  onProgress(60);

  // Create schedules for 5-day workers (Mo-Fr + Sa, one weekday rotating off)
  saturdayWorkers5Day.forEach((agentId, i) => {
    const baseIndex = agentCounts.saturdayConfig.sixDayWorkers + i;
    const weekdayShiftTypeName = saturdayWorkerWeekdayShifts[baseIndex];
    const saturdayShiftTypeName = saturdayShiftAssignments[baseIndex];
    
    const weekdayShift = shifts.find((s: any) => s.name === weekdayShiftTypeName);
    const saturdayShift = shifts.find((s: any) => s.name === saturdayShiftTypeName);

    // Rotate which weekday is off (1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri)
    const dayOff = ((i % 5) + 1);
    const workDays = [1, 2, 3, 4, 5, 6].filter(day => day !== dayOff);

    if (weekdayShift && saturdayShift) {
      schedulesToInsert.push({
        agent_id: agentId,
        week_start: weekStartStr,
        shift_type: mapShiftNameToDbType(weekdayShiftTypeName),
        shift_start: weekdayShift.start_time,
        shift_end: weekdayShift.end_time,
        break_start: '00:00:00',
        break_end: '00:00:00',
        day_off: dayOff,
        work_days: workDays,
        created_by: currentUserId,
      });

      // Create override for Saturday with Saturday shift
      overridesToInsert.push({
        agent_id: agentId,
        date: saturdayDate,
        shift_type: mapShiftNameToDbType(saturdayShiftTypeName),
        shift_start: saturdayShift.start_time,
        shift_end: saturdayShift.end_time,
        break_start: '00:00:00',
        break_end: '00:00:00',
        created_by: currentUserId,
      });
    } else {
      console.warn(`⚠️ Wochenschicht "${weekdayShiftTypeName}" oder Samstagsschicht "${saturdayShiftTypeName}" nicht gefunden!`);
    }
  });

  onProgress(80);

  onProgress(90);

  console.log('🗑️ Lösche alle bestehenden Pläne für diese Woche...', {
    weekStart: weekStartStr,
    dates: weekDates,
    affectedAgents: allAgentIds.length
  });

  // 1. Delete existing weekly schedules for this week
  const { error: deleteSchedulesError } = await supabase
    .from('weekly_schedules')
    .delete()
    .eq('week_start', weekStartStr)
    .in('agent_id', allAgentIds);

  if (deleteSchedulesError) {
    console.error('❌ Fehler beim Löschen der Schedules:', deleteSchedulesError);
    throw new Error(`Schedules konnten nicht gelöscht werden: ${deleteSchedulesError.message}`);
  }

  // 2. Delete ALL overrides for this entire week (Mo-So)
  const { error: deleteOverridesError } = await supabase
    .from('shift_overrides')
    .delete()
    .in('date', weekDates)  // ✅ ALLE Tage Mo-So
    .in('agent_id', allAgentIds);

  if (deleteOverridesError) {
    console.error('❌ Fehler beim Löschen der Overrides:', deleteOverridesError);
    throw new Error(`Overrides konnten nicht gelöscht werden: ${deleteOverridesError.message}`);
  }

  console.log('✅ Alte Pläne gelöscht:', {
    schedulesDeleted: 'success',
    overridesDeleted: 'success (alle 7 Tage)'
  });

  // Insert new schedules
  const { error: scheduleError } = await supabase
    .from('weekly_schedules')
    .insert(schedulesToInsert);

  if (scheduleError) throw scheduleError;

  // Insert Saturday overrides
  if (overridesToInsert.length > 0) {
    const { error: overrideError } = await supabase
      .from('shift_overrides')
      .insert(overridesToInsert);

    if (overrideError) throw overrideError;
  }

  console.log('✅ Auto-Fill erfolgreich:', {
    assignedSchedules: schedulesToInsert.length,
    saturdayOverrides: overridesToInsert.length,
    weekStart: weekStartStr,
    clearedDates: weekDates, // Zeigt, welche Tage gelöscht wurden
    randomSeed: Math.random().toString(36).substring(7),
  });

  onProgress(100);

  return {
    assigned: schedulesToInsert.length,
    overwritten: schedulesToInsert.length,
  };
}
