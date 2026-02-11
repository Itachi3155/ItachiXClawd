import { Clock } from "lucide-react";
import { useEffect, useState } from "react";

interface LivePauseIndicatorProps {
  pauses: any[];
  type: 'small' | 'large';
}

export function LivePauseIndicator({ pauses, type }: LivePauseIndicatorProps) {
  const [totalSeconds, setTotalSeconds] = useState(0);

  useEffect(() => {
    const calculateTotal = () => {
      if (!pauses || pauses.length === 0) {
        setTotalSeconds(0);
        return;
      }

      let total = 0;
      const now = new Date();

      pauses.forEach((pause: any) => {
        if (pause.start) {
          const endTime = pause.end ? new Date(pause.end) : now;
          const startTime = new Date(pause.start);
          total += Math.floor((endTime.getTime() - startTime.getTime()) / 1000);
        }
      });

      setTotalSeconds(total);
    };

    calculateTotal();
    const interval = setInterval(calculateTotal, 1000);

    return () => clearInterval(interval);
  }, [pauses]);

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const color = type === 'small' ? 'text-yellow-600' : 'text-orange-600';

  return (
    <div className={`flex items-center gap-1 ${color}`}>
      <Clock className="h-3 w-3" />
      <span className="text-xs tabular-nums">
        {formatTime(totalSeconds)}
      </span>
    </div>
  );
}
