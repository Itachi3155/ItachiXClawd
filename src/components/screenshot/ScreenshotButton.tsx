import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePageScreenshots } from "@/hooks/usePageScreenshots";
import { Progress } from "@/components/ui/progress";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function ScreenshotButton() {
  const { capturing, progress, currentPage, captureAllPages } =
    usePageScreenshots();

  if (capturing) {
    return (
      <Popover open>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            disabled
            className="bg-transparent text-primary-foreground border-0 gap-2"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            {progress}%
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="end"
          className="w-72 bg-card border border-border/50 shadow-xl"
        >
          <div className="space-y-3">
            <p className="text-sm font-semibold text-foreground">
              Screenshots werden erstellt...
            </p>
            <Progress value={progress} className="h-2" />
            <p className="text-xs text-muted-foreground truncate">
              {currentPage}
            </p>
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={captureAllPages}
      className="bg-transparent hover:bg-white/10 text-primary-foreground border-0 gap-2"
    >
      <Camera className="h-4 w-4" />
      Screenshots
    </Button>
  );
}
