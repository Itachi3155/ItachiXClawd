import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import TimeTrackingButtons from "@/components/time-tracking/TimeTrackingButtons";
import WorkSessionOverview from "@/components/time-tracking/WorkSessionOverview";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { Clock } from "lucide-react";

export default function TimeTracking() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          icon={Clock}
          title="Deine Arbeitszeit"
          subtitle="Erfasse und verwalte deine Arbeitsstunden"
        />
        
        {/* Time Tracking Controls */}
        <TimeTrackingButtons />
        
        {/* Work Session Overview */}
        <WorkSessionOverview />
      </div>
    </DashboardLayout>
  );
}