import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye, Activity, Pause, Clock } from "lucide-react";
import { WorkSessionWithPauses } from "@/services/timeTrackingService";
import { LivePauseIndicator } from "@/components/wmf/LivePauseIndicator";

const STATUS_COLORS = {
  working: 'bg-green-500/10 text-green-600 border-green-500/20',
  logged_in: 'bg-green-500/10 text-green-600 border-green-500/20',
  pause_small: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  paused_small: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  pause_large: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
  paused_large: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
  logged_out: 'bg-gray-500/10 text-gray-600 border-gray-500/20',
} as const;

interface TeamSessionsTableProps {
  sessions: WorkSessionWithPauses[];
  onAgentClick: (session: WorkSessionWithPauses) => void;
}

export function TeamSessionsTable({ sessions, onAgentClick }: TeamSessionsTableProps) {
  const getStatusIcon = (status: string) => {
    if (status === 'working' || status === 'logged_in') return <Activity className="h-3 w-3" />;
    if (status.includes('pause')) return <Pause className="h-3 w-3" />;
    return <Clock className="h-3 w-3" />;
  };

  const getStatusBadge = (status: string) => {
    const statusKey = status as keyof typeof STATUS_COLORS;
    const colorClass = STATUS_COLORS[statusKey] || STATUS_COLORS.logged_out;

    let text = status;
    if (status === 'working' || status === 'logged_in') text = 'Aktiv';
    if (status === 'paused_small' || status === 'pause_small') text = 'Kleine Pause';
    if (status === 'paused_large' || status === 'pause_large') text = 'Große Pause';
    if (status === 'logged_out') text = 'Ausgeloggt';

    return (
      <Badge variant="outline" className={colorClass}>
        {getStatusIcon(status)}
        <span className="ml-1">{text}</span>
      </Badge>
    );
  };

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Agent</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Netto</TableHead>
            <TableHead className="text-right">Geplant</TableHead>
            <TableHead className="text-right">Delta</TableHead>
            <TableHead className="text-right">Kleine Pausen</TableHead>
            <TableHead className="text-right">Große Pausen</TableHead>
            <TableHead className="text-right">Aktionen</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((session) => (
            <TableRow key={session.agent_id}>
              <TableCell className="font-medium">{session.agent_name}</TableCell>
              <TableCell>{getStatusBadge(session.session_status)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {session.net_hours?.toFixed(2)}h
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {session.planned_hours?.toFixed(2)}h
              </TableCell>
              <TableCell className={`text-right font-semibold tabular-nums ${
                session.delta_hours >= 0 ? 'text-green-600' : 'text-red-600'
              }`}>
                {session.delta_hours >= 0 ? '+' : ''}{session.delta_hours?.toFixed(2)}h
              </TableCell>
              <TableCell className="text-right">
                {session.small_pauses && session.small_pauses.length > 0 ? (
                  <LivePauseIndicator pauses={session.small_pauses} type="small" />
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell className="text-right">
                {session.large_pauses && session.large_pauses.length > 0 ? (
                  <LivePauseIndicator pauses={session.large_pauses} type="large" />
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Button variant="ghost" size="sm" onClick={() => onAgentClick(session)}>
                  <Eye className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
