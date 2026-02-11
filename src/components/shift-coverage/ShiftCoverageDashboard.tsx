import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { AlertCircle, CheckCircle, Users, Zap } from 'lucide-react';
import { ShiftAssignmentModal } from './ShiftAssignmentModal';
import { toast } from 'sonner';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';

interface ShiftCoverage {
  shift_id: string;
  start_time: string;
  end_time: string;
  required_agents: number;
  assigned_agents: number;
  available_agents: number;
  coverage_percent: number;
  status: 'full' | 'partial' | 'critical' | 'empty';
}

interface ShiftCoverageDashboardProps {
  projectId: string;
  selectedDate: Date;
}

export function ShiftCoverageDashboard({ projectId, selectedDate }: ShiftCoverageDashboardProps) {
  const [coverage, setCoverage] = useState<ShiftCoverage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedShift, setSelectedShift] = useState<string | null>(null);
  const [autoAssigning, setAutoAssigning] = useState(false);

  useEffect(() => {
    fetchCoverage();
  }, [projectId, selectedDate]);

  const fetchCoverage = async () => {
    try {
      setLoading(true);
      const dateStr = selectedDate.toISOString().split('T')[0];
      
      const { data, error } = await supabase.rpc('get_shift_coverage_status', {
        p_project_id: projectId,
        p_date: dateStr
      });

      if (error) throw error;
      setCoverage((data as any) || []);
    } catch (error) {
      console.error('Error fetching coverage:', error);
      toast.error('Fehler beim Laden der Schichtbesetzung');
    } finally {
      setLoading(false);
    }
  };

  const handleAutoAssign = async (shiftId?: string) => {
    try {
      setAutoAssigning(true);
      const dateStr = selectedDate.toISOString().split('T')[0];

      const { data, error } = await supabase.rpc('auto_assign_agents_to_shifts', {
        p_project_id: projectId,
        p_date: dateStr
      });

      if (error) throw error;

      const result = data?.[0];
      if (result) {
        toast.success(
          `${result.assigned_count} Agents zugewiesen${
            result.unassigned_count > 0 
              ? `, ${result.unassigned_count} Positionen offen` 
              : ''
          }`
        );
      }

      await fetchCoverage();
    } catch (error) {
      console.error('Error auto-assigning:', error);
      toast.error('Fehler bei der automatischen Zuweisung');
    } finally {
      setAutoAssigning(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'full': return 'text-green-600 bg-green-50';
      case 'partial': return 'text-yellow-600 bg-yellow-50';
      case 'critical': return 'text-orange-600 bg-orange-50';
      case 'empty': return 'text-red-600 bg-red-50';
      default: return 'text-muted-foreground bg-muted';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'full': return <CheckCircle className="w-4 h-4" />;
      case 'partial': return <AlertCircle className="w-4 h-4" />;
      case 'critical': return <AlertCircle className="w-4 h-4" />;
      case 'empty': return <AlertCircle className="w-4 h-4" />;
      default: return <Users className="w-4 h-4" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'full': return 'Vollständig besetzt';
      case 'partial': return 'Unterbesetzt';
      case 'critical': return 'Kritisch unterbesetzt';
      case 'empty': return 'Nicht besetzt';
      default: return status;
    }
  };

  if (loading) {
    return <LoadingSpinner text="Lade Schichtbesetzung..." />;
  }

  const handleGenerateFromPeakTimes = async () => {
    try {
      setAutoAssigning(true);
      const dateStr = selectedDate.toISOString().split('T')[0];

      const { data, error } = await supabase.rpc('auto_create_daily_shifts', {
        p_project_id: projectId,
        p_date: dateStr
      });

      if (error) throw error;

      toast.success(`${data} Schichten aus Peakzeiten erstellt`);
      await fetchCoverage();
    } catch (error) {
      console.error('Error generating shifts:', error);
      toast.error('Fehler beim Generieren der Schichten');
    } finally {
      setAutoAssigning(false);
    }
  };

  const handleGenerateAndAssign = async () => {
    try {
      setAutoAssigning(true);
      const dateStr = selectedDate.toISOString().split('T')[0];

      // Step 1: Create shifts from peak times
      toast.loading('Erstelle Schichten aus Peakzeiten...', { id: 'shift-creation' });
      const { data: shiftCount, error: createError } = await supabase.rpc(
        'auto_create_daily_shifts',
        { p_project_id: projectId, p_date: dateStr }
      );

      if (createError) throw createError;

      // Step 2: Assign agents to the created shifts
      toast.loading(`${shiftCount} Schichten erstellt, weise Agenten zu...`, { id: 'shift-creation' });
      const { data: assignResult, error: assignError } = await supabase.rpc(
        'auto_assign_agents_to_shifts',
        { p_project_id: projectId, p_date: dateStr }
      );

      if (assignError) throw assignError;

      const result = assignResult?.[0];
      toast.success(
        `${shiftCount} Schichten erstellt, ${result?.assigned_count || 0} Agenten zugewiesen${
          result?.unassigned_count > 0 
            ? `, ${result.unassigned_count} Positionen noch offen` 
            : ''
        }`,
        { id: 'shift-creation', duration: 5000 }
      );

      // Show warning if there are conflicts
      if (result?.conflicts && Array.isArray(result.conflicts) && result.conflicts.length > 0) {
        toast.warning(
          `${result.conflicts.length} Konflikte bei der Zuweisung`,
          { description: 'Bitte manuell prüfen', duration: 5000 }
        );
      }

      await fetchCoverage();
    } catch (error) {
      console.error('Error:', error);
      toast.error('Fehler beim Erstellen/Zuweisen der Schichten', { id: 'shift-creation' });
    } finally {
      setAutoAssigning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">
            Schichtbesetzung für {selectedDate.toLocaleDateString('de-DE', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </h3>
          <p className="text-sm text-muted-foreground">
            {coverage.length} Schichten geplant
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            onClick={handleGenerateAndAssign}
            disabled={autoAssigning}
          >
            <Zap className="w-4 h-4 mr-2" />
            Schichten erstellen & Agenten zuweisen
          </Button>
          <Button 
            variant="outline"
            onClick={() => handleAutoAssign()}
            disabled={autoAssigning || coverage.length === 0}
          >
            <Users className="w-4 h-4 mr-2" />
            Nur Agenten neu zuweisen
          </Button>
        </div>
      </div>

      {coverage.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-muted-foreground">
              Keine Schichten für diesen Tag geplant
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {coverage.map((shift) => (
            <Card 
              key={shift.shift_id}
              className="cursor-pointer hover:border-primary transition-colors"
              onClick={() => setSelectedShift(shift.shift_id)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="text-lg font-semibold">
                      {shift.start_time.substring(0, 5)} - {shift.end_time.substring(0, 5)}
                    </div>
                    <Badge variant="outline" className={getStatusColor(shift.status)}>
                      <span className="flex items-center gap-1">
                        {getStatusIcon(shift.status)}
                        {getStatusLabel(shift.status)}
                      </span>
                    </Badge>
                  </div>
                  <div className="text-sm font-medium">
                    {shift.assigned_agents}/{shift.required_agents} Agents
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Progress 
                    value={shift.coverage_percent} 
                    className="h-2"
                  />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {shift.assigned_agents} zugewiesen, {shift.available_agents} verfügbar
                    </span>
                    <span>{shift.coverage_percent.toFixed(0)}% besetzt</span>
                  </div>
                  {shift.status !== 'full' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full mt-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAutoAssign(shift.shift_id);
                      }}
                      disabled={autoAssigning}
                    >
                      <Zap className="w-3 h-3 mr-1" />
                      Auto-Assign für diese Schicht
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selectedShift && (
        <ShiftAssignmentModal
          shiftId={selectedShift}
          onClose={() => setSelectedShift(null)}
          onUpdate={fetchCoverage}
        />
      )}
    </div>
  );
}
