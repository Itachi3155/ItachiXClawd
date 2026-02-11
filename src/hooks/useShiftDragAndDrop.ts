import { useState } from 'react';
import { DragStartEvent, DragEndEvent } from '@dnd-kit/core';
import { toast } from 'sonner';
import { DragItem, DropTarget } from '@/components/shift-planning/types';
import { AgentWithSchedule } from '@/hooks/useShiftPlanning';

interface UseShiftDragAndDropProps {
  agents: AgentWithSchedule[];
  onSwapConfirm: (source: DragItem, target: DropTarget) => void;
}

export function useShiftDragAndDrop({ agents, onSwapConfirm }: UseShiftDragAndDropProps) {
  const [activeShift, setActiveShift] = useState<DragItem | null>(null);
  const [pendingSwap, setPendingSwap] = useState<{
    source: DragItem;
    target: DropTarget;
  } | null>(null);
  const [swapDialogOpen, setSwapDialogOpen] = useState(false);

  const validateShiftSwap = (
    source: DragItem,
    target: DropTarget
  ): { valid: boolean; message?: string } => {
    // Tausch ist immer erlaubt - auch für freie Tage
    // Die Logik in swapShiftMutation kümmert sich um die Details
    return { valid: true };
  };

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const dragData = active.data.current as DragItem;
    setActiveShift(dragData);
    document.body.style.cursor = 'grabbing';
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    document.body.style.cursor = 'default';

    if (!over || !activeShift) {
      setActiveShift(null);
      return;
    }

    const dropData = over.data.current as DropTarget;

    if (
      activeShift.agentId === dropData.agentId &&
      activeShift.date === dropData.date
    ) {
      setActiveShift(null);
      return;
    }

    const validation = validateShiftSwap(activeShift, dropData);
    if (!validation.valid) {
      toast.error(validation.message);
      setActiveShift(null);
      return;
    }

    setPendingSwap({
      source: activeShift,
      target: dropData
    });
    setSwapDialogOpen(true);
    setActiveShift(null);
  };

  const handleDragCancel = () => {
    setActiveShift(null);
    document.body.style.cursor = 'default';
  };

  const handleSwapDialogConfirm = (swapWholeWeek: boolean) => {
    if (!pendingSwap) return;
    onSwapConfirm(pendingSwap.source, pendingSwap.target);
    setPendingSwap(null);
  };

  return {
    activeShift,
    pendingSwap,
    swapDialogOpen,
    setSwapDialogOpen,
    handleDragStart,
    handleDragEnd,
    handleDragCancel,
    handleSwapDialogConfirm,
  };
}
