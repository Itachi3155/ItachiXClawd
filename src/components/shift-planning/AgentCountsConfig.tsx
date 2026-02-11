import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import type { AgentCounts, SaturdayShiftAssignment } from '@/hooks/useAgentDistribution';

interface AgentCountsConfigProps {
  agentCounts: AgentCounts;
  onUpdate: (counts: AgentCounts) => void;
}

export function AgentCountsConfig({ agentCounts, onUpdate }: AgentCountsConfigProps) {
  const handleWeekdayChange = (shiftName: string, value: number) => {
    onUpdate({
      ...agentCounts,
      weekdayShifts: {
        ...agentCounts.weekdayShifts,
        [shiftName]: value,
      },
    });
  };

  const handleSaturdayShiftChange = (index: number, value: number) => {
    const updatedSaturdayShifts = [...agentCounts.saturdayConfig.saturdayShifts];
    updatedSaturdayShifts[index] = { ...updatedSaturdayShifts[index], count: value };
    
    onUpdate({
      ...agentCounts,
      saturdayConfig: {
        ...agentCounts.saturdayConfig,
        saturdayShifts: updatedSaturdayShifts,
      },
    });
  };

  const handleSixDayChange = (value: number) => {
    onUpdate({
      ...agentCounts,
      saturdayConfig: {
        ...agentCounts.saturdayConfig,
        sixDayWorkers: value,
      },
    });
  };

  const handleFiveDayChange = (value: number) => {
    onUpdate({
      ...agentCounts,
      saturdayConfig: {
        ...agentCounts.saturdayConfig,
        fiveDayWorkers: value,
      },
    });
  };


  // Calculate totals
  const totalWeekdayShifts = Object.values(agentCounts.weekdayShifts).reduce((sum, count) => sum + count, 0);
  const totalSaturdayShifts = agentCounts.saturdayConfig.saturdayShifts.reduce(
    (sum, shift) => sum + shift.count,
    0
  );
  const totalSaturdayWorkers = agentCounts.saturdayConfig.sixDayWorkers + agentCounts.saturdayConfig.fiveDayWorkers;
  const isBalanced = totalSaturdayShifts === totalSaturdayWorkers;

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-sm font-semibold mb-2">Wochenschichten (Mo-Fr) - Alle Mitarbeiter</h4>
        <p className="text-xs text-muted-foreground mb-2">
          Gesamt-Pool inkl. Samstagsmitarbeiter
        </p>
        <div className="grid grid-cols-2 gap-3">
          {Object.entries(agentCounts.weekdayShifts).map(([shiftName, count]) => (
            <div key={shiftName}>
              <Label htmlFor={`weekday-${shiftName}`} className="text-xs">
                {shiftName}
              </Label>
              <Input
                id={`weekday-${shiftName}`}
                type="number"
                min="0"
                value={count}
                onChange={(e) => handleWeekdayChange(shiftName, parseInt(e.target.value) || 0)}
                className="mt-1"
              />
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Gesamt: {totalWeekdayShifts} Mitarbeiter
          <span className="text-primary ml-2">
            (davon {totalSaturdayWorkers} arbeiten auch Samstag)
          </span>
        </p>
      </div>

      <div>
        <h4 className="text-sm font-semibold mb-2">Samstags-Planung</h4>
        
        <div className="space-y-3">
          <div>
            <Label className="text-xs font-medium">Samstags-Schichten</Label>
            <div className="grid grid-cols-2 gap-3 mt-2">
              {agentCounts.saturdayConfig.saturdayShifts.map((shift, index) => (
                <div key={index}>
                  <Label htmlFor={`saturday-shift-${index}`} className="text-xs">
                    {shift.shiftName}
                  </Label>
                  <Input
                    id={`saturday-shift-${index}`}
                    type="number"
                    min="0"
                    value={shift.count}
                    onChange={(e) => handleSaturdayShiftChange(index, parseInt(e.target.value) || 0)}
                    className="mt-1"
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Gesamt: {totalSaturdayShifts} Mitarbeiter
            </p>
          </div>

          <div>
            <Label className="text-xs font-medium">Arbeitswoche</Label>
            <div className="grid grid-cols-2 gap-3 mt-2">
              <div>
                <Label htmlFor="six-day-workers" className="text-xs">
                  6-Tage-Woche (Mo-Sa)
                </Label>
                <Input
                  id="six-day-workers"
                  type="number"
                  min="0"
                  value={agentCounts.saturdayConfig.sixDayWorkers}
                  onChange={(e) => handleSixDayChange(parseInt(e.target.value) || 0)}
                  className="mt-1"
                />
                <p className="text-xs text-muted-foreground mt-0.5">Sonntag frei</p>
              </div>
              <div>
                <Label htmlFor="five-day-workers" className="text-xs">
                  5-Tage-Woche (Mo-Fr + Sa)
                </Label>
                <Input
                  id="five-day-workers"
                  type="number"
                  min="0"
                  value={agentCounts.saturdayConfig.fiveDayWorkers}
                  onChange={(e) => handleFiveDayChange(parseInt(e.target.value) || 0)}
                  className="mt-1"
                />
                <p className="text-xs text-muted-foreground mt-0.5">Ein Wochentag frei</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Gesamt: {totalSaturdayWorkers} Mitarbeiter
            </p>
          </div>
        </div>

        {!isBalanced && (
          <Alert variant="destructive" className="mt-3">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              Samstags-Schichten ({totalSaturdayShifts}) ≠ Arbeitswoche ({totalSaturdayWorkers})
            </AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  );
}
