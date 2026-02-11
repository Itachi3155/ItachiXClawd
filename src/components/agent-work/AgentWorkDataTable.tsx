import { WorkSessionData } from './types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { STATUS_LABELS, STATUS_COLORS, DayStatus } from '@/lib/constants/statusTypes';

interface AgentWorkDataTableProps {
  sessions: WorkSessionData[];
  showStatus?: boolean;
  compact?: boolean;
}

// Formatiere Pausenzeit (Minuten → hh:mm)
const formatPauseTime = (minutes: number | undefined) => {
  if (!minutes || minutes === 0) return '-';
  
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  
  if (hours === 0) {
    return `${mins}min`;
  }
  
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
};

// Formatiere Stunden minutengenau (z.B. 8.33h → "8h 20min")
const formatHoursMinutes = (hours: number) => {
  if (hours === 0) return '0h';
  
  const isNegative = hours < 0;
  const absHours = Math.abs(hours);
  
  const h = Math.floor(absHours);
  const m = Math.round((absHours - h) * 60);
  
  // Wenn Minuten = 60, zu nächster Stunde aufrunden
  if (m === 60) {
    return `${isNegative ? '-' : ''}${h + 1}h`;
  }
  
  if (m === 0) {
    return `${isNegative ? '-' : ''}${h}h`;
  }
  
  return `${isNegative ? '-' : ''}${h}h ${m}min`;
};

// Nutze zentrale DB-Berechnung für Produktivzeit
const calculateProductiveHours = (session: WorkSessionData): number => {
  return session.productive_hours || 0;
};

export function AgentWorkDataTable({ sessions, showStatus = true, compact = false }: AgentWorkDataTableProps) {
  const getStatusBadge = (status: string) => {
    const statusKey = status as DayStatus;
    const label = STATUS_LABELS[statusKey] || STATUS_LABELS.logged_out;
    const colorClass = STATUS_COLORS[statusKey] || STATUS_COLORS.logged_out;
    
    return (
      <Badge variant="outline" className={colorClass}>
        {label}
      </Badge>
    );
  };

  const getCellColor = (delta: number, isAbsent: boolean) => {
    if (isAbsent) return 'bg-gray-100 dark:bg-gray-800';
    if (delta > 0) return 'bg-green-50 dark:bg-green-950';
    if (delta < 0) return 'bg-red-50 dark:bg-red-950';
    return '';
  };

  return (
    <div className="border rounded-md overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Datum</TableHead>
            {!compact && <TableHead>Start</TableHead>}
            {!compact && <TableHead>Ende</TableHead>}
            <TableHead className="text-right">Geplant</TableHead>
            <TableHead className="text-right">Produktivzeit</TableHead>
            {!compact && <TableHead className="text-right">Pause Klein</TableHead>}
            {!compact && <TableHead className="text-right">Pause Groß</TableHead>}
            {!compact && <TableHead className="text-right">Bezahlte Zeit</TableHead>}
            <TableHead className="text-right">Differenz</TableHead>
            {showStatus && <TableHead>Status</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.length === 0 ? (
            <TableRow>
              <TableCell colSpan={compact ? (showStatus ? 7 : 6) : (showStatus ? 10 : 9)} className="text-center text-muted-foreground">
                Keine Daten vorhanden
              </TableCell>
            </TableRow>
          ) : (
            sessions.map((session) => {
              const isAbsent = session.is_sick || session.is_vacation;
              const productiveHours = calculateProductiveHours(session);
              
              return (
                <TableRow key={session.id} className={cn(getCellColor(session.delta_hours, isAbsent))}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {new Date(session.date).toLocaleDateString('de-DE', { 
                        weekday: 'short', 
                        day: '2-digit', 
                        month: '2-digit' 
                      })}
                      {session.is_sick && (
                        <Badge variant="destructive" className="text-xs">Krank</Badge>
                      )}
                      {session.is_vacation && (
                        <Badge variant="secondary" className="text-xs">Urlaub</Badge>
                      )}
                    </div>
                  </TableCell>
                  {!compact && (
                    <TableCell>
                      {session.start_time 
                        ? new Date(session.start_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
                        : '-'}
                    </TableCell>
                  )}
                  {!compact && (
                    <TableCell>
                      {session.end_time 
                        ? new Date(session.end_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
                        : '-'}
                    </TableCell>
                  )}
                  <TableCell className="text-right font-medium">
                    {formatHoursMinutes(session.planned_hours)}
                  </TableCell>
                  <TableCell className="text-right font-medium text-blue-700 dark:text-blue-400">
                    {formatHoursMinutes(productiveHours)}
                  </TableCell>
                  {!compact && (
                    <TableCell className="text-right text-yellow-700 dark:text-yellow-400">
                      {formatPauseTime(session.pause_small_total_minutes)}
                    </TableCell>
                  )}
                  {!compact && (
                    <TableCell className="text-right text-orange-700 dark:text-orange-400">
                      {formatPauseTime(session.pause_large_total_minutes)}
                    </TableCell>
                  )}
                  {!compact && (
                    <TableCell className="text-right font-medium text-green-700 dark:text-green-400">
                      {formatHoursMinutes(session.net_hours)}
                    </TableCell>
                  )}
                  <TableCell className={cn(
                    "text-right font-bold",
                    session.delta_hours > 0 && "text-green-600 dark:text-green-400",
                    session.delta_hours < 0 && "text-red-600 dark:text-red-400"
                  )}>
                    {session.delta_hours >= 0 ? '+' : ''}{formatHoursMinutes(session.delta_hours)}
                  </TableCell>
                  {showStatus && (
                    <TableCell>
                      {getStatusBadge(session.status)}
                    </TableCell>
                  )}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
