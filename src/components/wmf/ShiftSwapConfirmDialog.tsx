import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface ShiftSwapConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  agentAName: string;
  agentBName: string;
  date: string;
  onConfirm: (swapWholeWeek: boolean) => void;
}

export function ShiftSwapConfirmDialog({
  isOpen,
  onClose,
  agentAName,
  agentBName,
  date,
  onConfirm,
}: ShiftSwapConfirmDialogProps) {
  return (
    <AlertDialog open={isOpen} onOpenChange={onClose}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Schichten tauschen?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4">
              <p>
                Möchten Sie die Schichten von <strong>{agentAName}</strong> und{" "}
                <strong>{agentBName}</strong> tauschen?
              </p>
              <p className="text-sm text-muted-foreground">
                Datum: {new Date(date).toLocaleDateString('de-DE', { 
                  weekday: 'long', 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric' 
                })}
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
          <AlertDialogCancel>Abbrechen</AlertDialogCancel>
          <Button
            variant="outline"
            onClick={() => {
              onConfirm(false);
              onClose();
            }}
          >
            Nur diesen Tag
          </Button>
          <AlertDialogAction
            onClick={() => {
              onConfirm(true);
              onClose();
            }}
          >
            Ganze Woche
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
