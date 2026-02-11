import { ShiftTemplate } from './ShiftTemplateSelector';
import { ShiftAssignment, AgentWithSchedule } from '@/hooks/useShiftPlanning';

export type ShiftType = 
  | 'Frühschicht'
  | 'Mittelschicht'
  | 'Spätschicht'
  | 'Teilzeit'
  | 'Teilzeit_4h'
  | 'Teilzeit_6h'
  | 'Nachtschicht'
  | 'Wochenende'
  | 'Wochenende_Früh'
  | 'Wochenende_Spät'
  | 'Manuell'
  | 'Frei'
  | 'Krank'
  | 'Urlaub'
  | 'Nicht_geplant';

export interface DragItem {
  type: 'shift';
  agentId: string;
  agentName: string;
  date: string;
  schedule: ShiftAssignment;
}

export interface DropTarget {
  agentId: string;
  date: string;
  currentSchedule: ShiftAssignment | null;
}

export interface FilterOptions {
  searchTerm: string;
  shiftType: string;
  availability: string;
  viewMode: 'compact' | 'standard' | 'detailed';
}

export interface ShiftPlanningProps {
  projectId: string;
}

export interface ShiftCellProps {
  agent: AgentWithSchedule;
  day: Date;
  schedule: ShiftAssignment | null;
  template: ShiftTemplate | null;
  isDragEnabled: boolean;
  onShiftClick: (date: string, template: ShiftTemplate) => void;
}
