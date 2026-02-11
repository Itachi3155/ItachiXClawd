import { useAuth } from "@/hooks/useAuth";
import HRDashboard from "./dashboards/HRDashboard";
import TeamleaderDashboard from "./dashboards/TeamleaderDashboard";
import AgentDashboard from "./dashboards/AgentDashboard";
import WMFDashboard from "./dashboards/WMFDashboard";

export default function Dashboard() {
  const { userRole, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Route to appropriate dashboard based on user role
  switch (userRole) {
    case 'hr':
      return <HRDashboard />;
    case 'teamleader':
      return <TeamleaderDashboard />;
    case 'wmf':
      return <WMFDashboard />;
    case 'agent':
    default:
      return <AgentDashboard />;
  }
}