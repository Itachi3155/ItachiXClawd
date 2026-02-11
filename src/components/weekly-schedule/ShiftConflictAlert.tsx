import { useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, AlertCircle, Info } from "lucide-react";

interface ShiftConflict {
  id: string;
  agent_id: string;
  conflict_type: string;
  conflict_date: string;
  details: any;
  severity: "info" | "warning" | "error";
  resolved: boolean;
}

interface ShiftConflictAlertProps {
  projectId?: string;
  agentId?: string;
  weekStart?: Date;
}

const CONFLICT_TYPE_LABELS = {
  overlap: "Überschneidung",
  rest_period: "Ruhezeit unterschritten",
  max_hours: "Maximale Wochenstunden",
  understaffed: "Unterbesetzung",
};

const SEVERITY_ICONS = {
  info: Info,
  warning: AlertCircle,
  error: AlertTriangle,
};

const SEVERITY_COLORS = {
  info: "bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800",
  warning: "bg-yellow-50 dark:bg-yellow-950/30 border-yellow-200 dark:border-yellow-800",
  error: "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800",
};

export function ShiftConflictAlert({
  projectId,
  agentId,
  weekStart,
}: ShiftConflictAlertProps) {
  const [conflicts, setConflicts] = useState<ShiftConflict[]>([]);
  const [loading, setLoading] = useState(false);
  const [tableExists, setTableExists] = useState(true);

  useEffect(() => {
    fetchConflicts();
  }, [projectId, agentId, weekStart]);

  const fetchConflicts = async () => {
    // Skip if table doesn't exist
    if (!tableExists) return;
    
    setLoading(true);
    try {
      let query = supabase
        .from("shift_conflicts" as any)
        .select("*")
        .eq("resolved", false);

      if (projectId) {
        query = query.eq("project_id", projectId);
      }

      if (agentId) {
        query = query.eq("agent_id", agentId);
      }

      if (weekStart) {
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 6);
        query = query
          .gte("conflict_date", weekStart.toISOString().split("T")[0])
          .lte("conflict_date", weekEnd.toISOString().split("T")[0]);
      }

      const { data, error } = await query.order("severity", { ascending: false });

      if (error) {
        // Check if error is due to table not existing
        if (error.code === 'PGRST205') {
          console.log('Shift conflicts table not yet created, skipping conflict detection');
          setTableExists(false);
          return;
        }
        throw error;
      }
      setConflicts((data || []) as unknown as ShiftConflict[]);
    } catch (error) {
      console.error("Fehler beim Laden der Konflikte:", error);
    } finally {
      setLoading(false);
    }
  };

  // Don't render anything if table doesn't exist, loading, or no conflicts
  if (!tableExists || loading || conflicts.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      {conflicts.map((conflict) => {
        const Icon = SEVERITY_ICONS[conflict.severity];
        return (
          <Alert key={conflict.id} className={SEVERITY_COLORS[conflict.severity]}>
            <Icon className="h-4 w-4" />
            <AlertTitle className="flex items-center gap-2">
              {CONFLICT_TYPE_LABELS[conflict.conflict_type as keyof typeof CONFLICT_TYPE_LABELS] || conflict.conflict_type}
              <Badge variant={conflict.severity === "error" ? "destructive" : "secondary"} className="text-xs">
                {conflict.severity}
              </Badge>
            </AlertTitle>
            <AlertDescription className="text-sm">
              {conflict.details?.message || "Konflikt erkannt"}
            </AlertDescription>
          </Alert>
        );
      })}
    </div>
  );
}