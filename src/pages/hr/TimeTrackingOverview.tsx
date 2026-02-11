import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import EnhancedLiveDashboard from "@/components/time-tracking/EnhancedLiveDashboard";
// import AuditLogView from "@/components/time-tracking/AuditLogView";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function TimeTrackingOverview() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Arbeitszeit-Übersicht (Alle Projekte)</h1>
        <Tabs defaultValue="dashboard" className="w-full">
          <TabsList>
            <TabsTrigger value="dashboard">Live Dashboard</TabsTrigger>
            <TabsTrigger value="audit">Audit-Log</TabsTrigger>
          </TabsList>
          <TabsContent value="dashboard">
            <EnhancedLiveDashboard userRole="hr" />
          </TabsContent>
          <TabsContent value="audit">
        {/* <AuditLogView projectId={projectId} /> */}
        <div className="text-muted-foreground">Audit-Logs für HR in Entwicklung</div>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}