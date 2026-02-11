import { WeeklyDistributionCell } from './types';
import { getHeatmapColor, getStatusIcon, calculateAverageDistribution } from '@/lib/utils/coverageUtils';
import { HourlyDistribution } from './types';
import { format } from 'date-fns';

interface WeekHeatmapChartProps {
  data: WeeklyDistributionCell[];
  onCellClick?: (day: string, timeSlot: string, date: Date) => void;
}

export function WeekHeatmapChart({ data, onCellClick }: WeekHeatmapChartProps) {
  // Exclude Sunday (index 6)
  const dayNames = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const validDayIndices = [0, 1, 2, 3, 4, 5]; // Monday to Saturday only
  
  // Get unique time slots from data (30-minute precision)
  const timeSlots = Array.from(new Set(data.map(cell => cell.hour))).sort();

  // Calculate row averages (per time slot across all days)
  const getRowAverage = (timeSlot: string): number => {
    const slotCells = data.filter(cell => cell.hour === timeSlot);
    if (slotCells.length === 0) return 0;
    const sum = slotCells.reduce((acc, cell) => acc + cell.distribution, 0);
    return Math.round((sum / slotCells.length) * 10) / 10;
  };

  // Calculate column averages (per day across all hours)
  const getColumnAverage = (dayIndex: number): number => {
    const dayCells = data.filter(cell => cell.dayIndex === dayIndex);
    if (dayCells.length === 0) return 0;
    const sum = dayCells.reduce((acc, cell) => acc + cell.distribution, 0);
    return Math.round((sum / dayCells.length) * 10) / 10;
  };

  // Get cell data for specific day and time slot
  const getCell = (dayIndex: number, timeSlot: string): WeeklyDistributionCell | undefined => {
    return data.find(cell => cell.dayIndex === dayIndex && cell.hour === timeSlot);
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className="border border-border px-2 py-1 bg-muted text-muted-foreground font-medium sticky left-0 z-10 text-xs">
              Zeit
            </th>
            {validDayIndices.map((idx) => {
              const day = dayNames[idx];
              const dayDate = data.find(cell => cell.dayIndex === idx)?.date;
              const dateLabel = dayDate ? format(dayDate, 'dd.MM.') : '';
              
              return (
                <th 
                  key={day} 
                  className="border border-border px-2 py-1 bg-muted text-foreground font-medium min-w-[70px]"
                >
                  <div className="font-semibold text-xs">{day}</div>
                  <div className="text-[10px] text-muted-foreground font-normal">{dateLabel}</div>
                  <div className="text-[10px] text-muted-foreground font-normal mt-0.5">
                    Ø {getColumnAverage(idx)}%
                  </div>
                </th>
              );
            })}
            <th className="border border-border px-2 py-1 bg-muted text-muted-foreground font-medium text-xs">
              Ø
            </th>
          </tr>
        </thead>
        <tbody>
          {timeSlots.map(timeSlot => (
            <tr key={timeSlot}>
              <td className="border border-border px-2 py-1 font-mono text-muted-foreground bg-muted sticky left-0 z-10 text-xs">
                {timeSlot}
              </td>
              {validDayIndices.map((dayIndex) => {
                const day = dayNames[dayIndex];
                const cell = getCell(dayIndex, timeSlot);
                const bgColor = cell ? getHeatmapColor(cell.distribution, cell.status) : '#f3f4f6';
                const textColor = cell && cell.distribution > 40 ? '#ffffff' : '#000000';
                
                // Enhanced tooltip with coverage info and fallback
                const workingPercent = cell && cell.total_agents > 0 
                  ? Math.round((cell.agents_working / cell.total_agents) * 100)
                  : 0;
                
                const tooltipText = cell 
                  ? cell.required_agents
                    ? `${day} ${timeSlot} - ${cell.agents_working} von ${cell.required_agents} benötigt (${cell.coverage_percent}% Abdeckung) - ${workingPercent}% vom Team arbeiten`
                    : `${day} ${timeSlot} - ${cell.agents_working} von ${cell.total_agents} Agenten arbeiten (${workingPercent}%)`
                  : 'Keine Daten';
                
                return (
                  <td 
                    key={`${day}-${timeSlot}`}
                    className="border border-border px-1.5 py-1 text-center cursor-pointer hover:opacity-80 transition-opacity"
                    style={{
                      backgroundColor: bgColor,
                      color: textColor
                    }}
                    onClick={() => cell && onCellClick?.(day, timeSlot, cell.date)}
                    title={tooltipText}
                  >
                    {cell ? (
                      <div>
                        <div className="font-semibold text-sm">
                          {cell.agents_working}
                        </div>
                        {cell.required_agents ? (
                          <div className="text-[10px] opacity-75">
                            / {cell.required_agents} ({cell.coverage_percent}%)
                          </div>
                        ) : (
                          <div className="text-[10px] opacity-75">
                            {workingPercent}%
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-muted-foreground">-</div>
                    )}
                  </td>
                );
              })}
              <td className="border border-border px-2 py-1 text-center bg-muted font-medium text-xs">
                {getRowAverage(timeSlot)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      
      {/* Legend */}
      <div className="mt-4 flex items-center gap-4 text-xs flex-wrap">
        <span className="font-medium text-foreground">Farblegende:</span>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 rounded" style={{ backgroundColor: '#22c55e' }}></div>
          <span className="text-muted-foreground">Ausgeglichen</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 rounded" style={{ backgroundColor: '#eab308' }}></div>
          <span className="text-muted-foreground">Überbesetzt</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 rounded" style={{ backgroundColor: '#ef4444' }}></div>
          <span className="text-muted-foreground">Unterbesetzt</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-4 h-4 rounded bg-muted border border-border"></div>
          <span className="text-muted-foreground">Keine Daten</span>
        </div>
      </div>
    </div>
  );
}
