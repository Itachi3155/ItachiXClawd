import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, Calendar, Activity, Users, ArrowLeft, Clock, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface Project {
  id: string;
  name: string;
  description?: string;
}

export default function ProjectDetail() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (projectId && profile?.id) {
      fetchProject();
    }
  }, [projectId, profile]);

  const fetchProject = async () => {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('id, name, description')
        .eq('id', projectId)
        .single();

      if (error) throw error;
      setProject(data);
    } catch (error) {
      console.error('Error fetching project:', error);
    } finally {
      setLoading(false);
    }
  };

  const menuItems = [
    {
      title: "Forecast & Analyse",
      description: "Soll/Ist-Vergleich und Abdeckungsanalyse",
      icon: TrendingUp,
      path: `/wmf/project/${projectId}/forecast`,
      color: "text-blue-600",
      bgColor: "bg-blue-50 hover:bg-blue-100"
    },
    {
      title: "Schichtplanung",
      description: "Erstellen und verwalten Sie Wochenpläne",
      icon: Calendar,
      path: `/wmf/project/${projectId}/shift-planning`,
      color: "text-green-600",
      bgColor: "bg-green-50 hover:bg-green-100"
    },
    {
      title: "Live Status",
      description: "Echtzeit-Übersicht aller Agenten und deren Status",
      icon: Activity,
      path: `/wmf/project/${projectId}/live-status`,
      color: "text-purple-600",
      bgColor: "bg-purple-50 hover:bg-purple-100"
    },
    {
      title: "Agenten Übersicht",
      description: "Gestempelte Historie und geplante Arbeitszeiten",
      icon: Clock,
      path: `/wmf/project/${projectId}/agent-work-history`,
      color: "text-pink-600",
      bgColor: "bg-pink-50 hover:bg-pink-100"
    },
    {
      title: "Krankmeldungen",
      description: "Verwalten Sie Abwesenheiten und Krankmeldungen",
      icon: Users,
      path: `/wmf/project/${projectId}/absences`,
      color: "text-orange-600",
      bgColor: "bg-orange-50 hover:bg-orange-100"
    },
    {
      title: "Urlaubsanträge",
      description: "Verwalten Sie Urlaubsanträge der Agenten",
      icon: Calendar,
      path: `/wmf/project/${projectId}/vacations`,
      color: "text-teal-600",
      bgColor: "bg-teal-50 hover:bg-teal-100"
    },
    {
      title: "Zeiterfassung-Management",
      description: "Sessions bereinigen & manuell anpassen",
      icon: Settings,
      path: `/wmf/project/${projectId}/time-tracking-management`,
      color: "text-purple-600",
      bgColor: "bg-purple-50 hover:bg-purple-100"
    }
  ];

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
        {/* Header with Back Button */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/dashboard')}
            className="h-10 w-10"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{project?.name || 'Projekt'}</h1>
            {project?.description && (
              <p className="text-muted-foreground mt-2">{project.description}</p>
            )}
          </div>
        </div>

        {/* Menu Grid */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-2">
          {menuItems.map((item) => (
            <Card
              key={item.path}
              className={`cursor-pointer transition-all border-2 hover:shadow-lg ${item.bgColor}`}
              onClick={() => navigate(item.path)}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  <div className={`p-3 rounded-lg bg-white shadow-sm ${item.color}`}>
                    <item.icon className="h-6 w-6" />
                  </div>
                  <span>{item.title}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">{item.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
