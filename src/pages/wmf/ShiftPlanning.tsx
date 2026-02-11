import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Button } from "@/components/ui/button";
import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Calendar as CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { ShiftPlanningGridEnhanced } from "@/components/shift-planning/ShiftPlanningGridEnhanced";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShiftCoverageChart } from "@/components/shift-coverage/ShiftCoverageChart";
import { PeakTimeManager } from "@/components/shift-planning/PeakTimeManager";
import { ProjectShiftTemplates } from "@/components/shift-planning/ProjectShiftTemplates";
import { QuickShiftPlanner } from "@/components/shift-planning/QuickShiftPlanner";
import { ShiftUploadManager } from "@/components/shift-planning/ShiftUploadManager";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";

interface Project {
  id: string;
  name: string;
  description?: string;
}

export default function ShiftPlanning() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date());

  useEffect(() => {
    if (projectId) {
      fetchData();
    }
  }, [projectId]);

  const fetchData = async () => {
    try {
      setLoading(true);

      // Fetch project
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('id, name, description')
        .eq('id', projectId)
        .single();

      if (projectError) throw projectError;
      setProject(projectData);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching data:', error);
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(`/wmf/project/${projectId}`)}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Schichtplanung - {project?.name}</h1>
            <p className="text-muted-foreground mt-1">
              Verwalten Sie Schichten und weisen Sie Agenten zu
            </p>
          </div>
        </div>

        {/* Main Content */}
        <Tabs defaultValue="schedule" className="space-y-6">
          <TabsList className="grid w-full grid-cols-6 max-w-4xl">
            <TabsTrigger value="schedule">Schichtplanung</TabsTrigger>
            <TabsTrigger value="quick">Schnellplanung</TabsTrigger>
            <TabsTrigger value="templates">Schichtvorlagen</TabsTrigger>
            <TabsTrigger value="coverage">Schichtabdeckung</TabsTrigger>
            <TabsTrigger value="peak-times">Peakzeiten</TabsTrigger>
            <TabsTrigger value="upload">Upload</TabsTrigger>
          </TabsList>

          <TabsContent value="schedule" className="space-y-6">
            {projectId && <ShiftPlanningGridEnhanced projectId={projectId} />}
          </TabsContent>

          <TabsContent value="quick">
            {projectId && <QuickShiftPlanner projectId={projectId} />}
          </TabsContent>

          <TabsContent value="templates">
            {projectId && <ProjectShiftTemplates projectId={projectId} />}
          </TabsContent>

          <TabsContent value="coverage">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <CalendarIcon className="h-5 w-5" />
                    Schichtbesetzung
                  </CardTitle>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline">
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {format(selectedDate, 'PPP', { locale: de })}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="end">
                      <Calendar
                        mode="single"
                        selected={selectedDate}
                        onSelect={(date) => date && setSelectedDate(date)}
                        locale={de}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </CardHeader>
            <CardContent>
              {projectId && (
                <ShiftCoverageChart 
                  projectId={projectId}
                  selectedDate={selectedDate}
                />
              )}
            </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="peak-times">
            {projectId && <PeakTimeManager projectId={projectId} />}
          </TabsContent>

          <TabsContent value="upload">
            {projectId && <ShiftUploadManager projectId={projectId} />}
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
