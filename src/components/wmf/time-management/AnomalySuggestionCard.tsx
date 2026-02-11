import { Button } from "@/components/ui/button";
import { Check, X, ExternalLink, Plus, UserX } from "lucide-react";
import { cn } from "@/lib/utils";
import { Anomaly, ANOMALY_TYPE_LABELS, SEVERITY_CONFIG } from "./types";

interface AnomalySuggestionCardProps {
  anomaly: Anomaly;
  onApplySuggestion?: (anomaly: Anomaly) => void;
  onDismiss?: (anomaly: Anomaly) => void;
  onViewDetails?: (anomaly: Anomaly) => void;
  onCreateSession?: (anomaly: Anomaly) => void;
  onMarkAbsent?: (anomaly: Anomaly) => void;
  isApplying?: boolean;
}

export default function AnomalySuggestionCard({
  anomaly,
  onApplySuggestion,
  onDismiss,
  onViewDetails,
  onCreateSession,
  onMarkAbsent,
  isApplying = false,
}: AnomalySuggestionCardProps) {
  const severityConfig = SEVERITY_CONFIG[anomaly.severity];
  const typeLabel = ANOMALY_TYPE_LABELS[anomaly.type];
  const isMissingSession = anomaly.type === 'missing_session';

  const formatSuggestionValue = (field: string, value: string | number | null): string => {
    if (value === null) return 'Entfernen';
    
    if (field === 'end_time' && typeof value === 'string') {
      const date = new Date(value);
      return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    }
    
    if (field.includes('minutes')) {
      return `${value} Min.`;
    }
    
    return String(value);
  };

  return (
    <div
      className={cn(
        "border rounded-lg p-4 space-y-3",
        severityConfig.bgClassName
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("text-sm font-semibold", severityConfig.className)}>
              {severityConfig.label}
            </span>
            <span className="text-sm text-muted-foreground">|</span>
            <span className="text-sm font-medium">{typeLabel}</span>
          </div>
          
          <div className="mt-1">
            <span className="font-medium">{anomaly.agent_name}</span>
            {anomaly.project_name && (
              <>
                <span className="text-muted-foreground mx-2">·</span>
                <span className="text-sm text-primary font-medium">{anomaly.project_name}</span>
              </>
            )}
            <span className="text-muted-foreground mx-2">·</span>
            <span className="text-muted-foreground">
              {new Date(anomaly.date).toLocaleDateString('de-DE', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
              })}
            </span>
          </div>
          
          <p className="text-sm text-muted-foreground mt-1">
            {anomaly.description}
          </p>
        </div>
      </div>

      {anomaly.suggestion && (
        <div className="bg-background/50 rounded-md p-3 border border-border/50">
          <div className="text-sm">
            <span className="text-muted-foreground">Vorschlag: </span>
            <span className="font-medium">
              {anomaly.suggestion.field === 'end_time' ? 'Endzeit' : anomaly.suggestion.field} auf{' '}
              {formatSuggestionValue(anomaly.suggestion.field, anomaly.suggestion.suggestedValue)} setzen
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{anomaly.suggestion.reason}</p>
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        {/* Standard suggestion apply button */}
        {anomaly.suggestion && onApplySuggestion && (
          <Button
            size="sm"
            onClick={() => onApplySuggestion(anomaly)}
            disabled={isApplying}
            className="flex-1 sm:flex-none"
          >
            <Check className="h-4 w-4 mr-1" />
            Anwenden
          </Button>
        )}

        {/* Missing session specific actions */}
        {isMissingSession && onCreateSession && (
          <Button
            size="sm"
            onClick={() => onCreateSession(anomaly)}
            disabled={isApplying}
            className="flex-1 sm:flex-none"
          >
            <Plus className="h-4 w-4 mr-1" />
            Session anlegen
          </Button>
        )}

        {isMissingSession && onMarkAbsent && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onMarkAbsent(anomaly)}
            disabled={isApplying}
            className="flex-1 sm:flex-none"
          >
            <UserX className="h-4 w-4 mr-1" />
            Abwesenheit
          </Button>
        )}
        
        {onViewDetails && !isMissingSession && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onViewDetails(anomaly)}
            className="flex-1 sm:flex-none"
          >
            <ExternalLink className="h-4 w-4 mr-1" />
            Details
          </Button>
        )}
        
        {onDismiss && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDismiss(anomaly)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
