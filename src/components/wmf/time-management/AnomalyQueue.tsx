import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertTriangle, Filter, RefreshCw } from "lucide-react";
import { Anomaly, AnomalySeverity, SEVERITY_CONFIG } from "./types";
import AnomalySuggestionCard from "./AnomalySuggestionCard";

interface AnomalyQueueProps {
  anomalies: Anomaly[];
  onApplySuggestion: (anomaly: Anomaly) => Promise<void>;
  onViewDetails: (anomaly: Anomaly) => void;
  onCreateSession?: (anomaly: Anomaly) => void;
  onMarkAbsent?: (anomaly: Anomaly) => void;
  onRefresh: () => void;
  loading?: boolean;
}

export default function AnomalyQueue({
  anomalies,
  onApplySuggestion,
  onViewDetails,
  onCreateSession,
  onMarkAbsent,
  onRefresh,
  loading = false,
}: AnomalyQueueProps) {
  const [filterSeverity, setFilterSeverity] = useState<AnomalySeverity | 'all'>('all');
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const filteredAnomalies = anomalies.filter(a => {
    if (dismissedIds.has(a.id)) return false;
    if (filterSeverity !== 'all' && a.severity !== filterSeverity) return false;
    return true;
  });

  const severityCounts = {
    critical: anomalies.filter(a => a.severity === 'critical' && !dismissedIds.has(a.id)).length,
    high: anomalies.filter(a => a.severity === 'high' && !dismissedIds.has(a.id)).length,
    medium: anomalies.filter(a => a.severity === 'medium' && !dismissedIds.has(a.id)).length,
    low: anomalies.filter(a => a.severity === 'low' && !dismissedIds.has(a.id)).length,
  };

  const handleDismiss = (anomaly: Anomaly) => {
    setDismissedIds(prev => new Set([...prev, anomaly.id]));
  };

  const handleApplySuggestion = async (anomaly: Anomaly) => {
    setApplyingId(anomaly.id);
    try {
      await onApplySuggestion(anomaly);
      // Don't dismiss - the anomaly will be removed when data refreshes
    } finally {
      setApplyingId(null);
    }
  };

  const totalActive = filteredAnomalies.length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            <CardTitle className="text-lg">Anomalie-Queue</CardTitle>
            {totalActive > 0 && (
              <Badge variant="secondary">{totalActive}</Badge>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
        <CardDescription>
          Automatisch erkannte Probleme in den Zeiterfassungsdaten
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Severity Filter Badges */}
        <div className="flex flex-wrap gap-2">
          <Badge
            variant={filterSeverity === 'all' ? 'default' : 'outline'}
            className="cursor-pointer"
            onClick={() => setFilterSeverity('all')}
          >
            <Filter className="h-3 w-3 mr-1" />
            Alle ({anomalies.length - dismissedIds.size})
          </Badge>
          
          {(Object.keys(severityCounts) as AnomalySeverity[]).map(severity => {
            const count = severityCounts[severity];
            if (count === 0) return null;
            
            const config = SEVERITY_CONFIG[severity];
            const colorClass = severity === 'high' ? 'text-amber-600 dark:text-amber-400' : config.className;
            return (
              <Badge
                key={severity}
                variant={filterSeverity === severity ? 'default' : 'outline'}
                className={`cursor-pointer ${filterSeverity !== severity ? config.className : ''}`}
                onClick={() => setFilterSeverity(severity)}
              >
                {config.label} ({count})
              </Badge>
            );
          })}
        </div>

        {/* Anomaly List */}
        {filteredAnomalies.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            {anomalies.length === 0 
              ? 'Keine Anomalien erkannt' 
              : 'Keine Anomalien für diesen Filter'}
          </div>
        ) : (
          <ScrollArea className="h-[400px] pr-4">
            <div className="space-y-3">
              {filteredAnomalies.map(anomaly => (
                <AnomalySuggestionCard
                  key={anomaly.id}
                  anomaly={anomaly}
                  onApplySuggestion={handleApplySuggestion}
                  onDismiss={handleDismiss}
                  onViewDetails={onViewDetails}
                  onCreateSession={onCreateSession}
                  onMarkAbsent={onMarkAbsent}
                  isApplying={applyingId === anomaly.id}
                />
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
