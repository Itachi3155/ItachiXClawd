import { WorkSession } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/common/EmptyState';
import { Clock } from 'lucide-react';
import { formatDisplayDate, formatTime, formatDuration } from '@/lib/utils/dateUtils';
import { getSessionStatusDisplay, calculateWorkSessionMetrics } from '@/lib/utils/workTimeUtils';

interface WorkSessionsTableProps {
  sessions: WorkSession[];
  loading?: boolean;
  title?: string;
}

export function WorkSessionsTable({ 
  sessions, 
  loading = false, 
  title = 'Arbeitszeiten' 
}: WorkSessionsTableProps) {
  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </CardContent>
      </Card>
    );
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={Clock}
        title="Keine Arbeitszeiten gefunden"
        description="Es wurden noch keine Arbeitszeiten erfasst."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>Ende</TableHead>
                <TableHead>Soll-Std.</TableHead>
                <TableHead>Ist-Std.</TableHead>
                <TableHead>Produktiv-Std.</TableHead>
                <TableHead>Delta</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((session) => {
                const metrics = calculateWorkSessionMetrics(session);
                const statusDisplay = getSessionStatusDisplay(session.status);
                
                return (
                  <TableRow key={session.id}>
                    <TableCell className="font-medium">
                      {formatDisplayDate(session.date)}
                    </TableCell>
                    <TableCell>
                      {session.start_time ? formatTime(session.start_time) : '-'}
                    </TableCell>
                    <TableCell>
                      {session.end_time ? formatTime(session.end_time) : '-'}
                    </TableCell>
                    <TableCell>
                      {formatDuration(metrics.plannedHours)}
                    </TableCell>
                    <TableCell>
                      {formatDuration(metrics.netHours)}
                    </TableCell>
                    <TableCell>
                      {formatDuration(metrics.productiveHours)}
                    </TableCell>
                    <TableCell>
                      <span className={`${
                        metrics.deltaHours > 0 ? 'text-success' : 
                        metrics.deltaHours < 0 ? 'text-destructive' : 
                        'text-muted-foreground'
                      }`}>
                        {metrics.deltaHours >= 0 ? '+' : ''}{formatDuration(Math.abs(metrics.deltaHours))}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusDisplay.variant}>
                        {statusDisplay.text}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}