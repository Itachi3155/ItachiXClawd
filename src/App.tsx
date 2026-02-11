import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { DocumentTitleManager } from "@/components/DocumentTitleManager";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";
import HRManagement from "./pages/hr/HRManagement";
import VacationRequests from "./pages/hr/VacationRequests";
import ProjectOverview from "./pages/hr/ProjectOverview";
import AllAgentsOverview from "./pages/hr/AllAgentsOverview";

import WeeklyPlan from "./pages/teamleader/WeeklyPlan";
import TeamManagement from "./pages/teamleader/TeamManagement";
import TeamOverview from "./pages/teamleader/TeamOverview";
import TeamVacationOverview from "./pages/teamleader/TeamVacationOverview";

import VacationRequest from "./pages/agent/VacationRequest";
import SickRequest from "./pages/agent/SickRequest";

import WeeklyScheduleView from "./pages/agent/WeeklyScheduleView";
import TimeTracking from "./pages/agent/TimeTracking";
import Neuigkeiten from "./pages/agent/Neuigkeiten";
import MySalary from "./pages/agent/MySalary";

import TimeTrackingDashboard from "./pages/teamleader/TimeTrackingDashboard";
import TimeTrackingOverview from "./pages/hr/TimeTrackingOverview";
import TeamleaderLiveStatus from "./pages/teamleader/LiveStatus";
import FeedbackEntry from "./pages/teamleader/FeedbackEntry";
import FeedbackView from "./pages/agent/FeedbackView";
import AgentMessaging from "./pages/teamleader/AgentMessaging";
import WorkHistory from "./pages/agent/WorkHistory";
import PauseManagement from "./pages/teamleader/PauseManagement";
import SalaryOverview from "./pages/teamleader/SalaryOverview";

// WMF Routes
import ShiftPlanning from "./pages/wmf/ShiftPlanning";
import LiveStatus from "./pages/wmf/LiveStatus";
import Forecast from "./pages/wmf/Forecast";
import Absences from "./pages/wmf/Absences";
import ProjectDetail from "./pages/wmf/ProjectDetail";
import AgentWorkHistory from "./pages/wmf/AgentWorkHistory";
import VacationManagement from "./pages/wmf/VacationManagement";
import TimeTrackingManagement from "./pages/wmf/TimeTrackingManagement";
import ChangePassword from "./pages/settings/ChangePassword";
import TimeTrackerPopup from "./pages/agent/TimeTrackerPopup";
import Presentation from "./pages/Presentation";

const queryClient = new QueryClient();

const App = () => {
  // Pruefen ob wir im Pop-up Fenster sind - bei jedem Render pruefen
  const isPopupWindow = typeof window !== 'undefined' && window.location.pathname === '/time-tracker-popup';
  
  // Pop-up hat eigene minimale Provider-Struktur - komplett isoliert
  if (isPopupWindow) {
    return <TimeTrackerPopup />;
  }
  
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AuthProvider>
            <DocumentTitleManager />
            <Routes>
              <Route path="/" element={<Auth />} />
              <Route path="/presentation" element={<Presentation />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/login" element={<Auth />} />
              <Route 
                path="/dashboard" 
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/statistics" 
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/schedule" 
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/vacation" 
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/team-management" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/sales-input" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/hr-management" 
                element={
                  <ProtectedRoute allowedRoles={['hr']}>
                    <HRManagement />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/vacation-requests" 
                element={
                  <ProtectedRoute allowedRoles={['hr']}>
                    <VacationRequests />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/project-overview" 
                element={
                  <ProtectedRoute allowedRoles={['hr']}>
                    <ProjectOverview />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/all-agents" 
                element={
                  <ProtectedRoute allowedRoles={['hr']}>
                    <AllAgentsOverview />
                  </ProtectedRoute>
                }
              />
              <Route 
                path="/hr-time-tracking" 
                element={
                  <ProtectedRoute allowedRoles={['hr']}>
                    <TimeTrackingOverview />
                  </ProtectedRoute>
                } 
              />
              
              {/* Teamleader Routes */}
              <Route 
                path="/weekly-plan" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <WeeklyPlan />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/team-overview" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <TeamOverview />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/team-management-detail" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <TeamManagement />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/teamleader-time-tracking" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <TimeTrackingDashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/teamleader-live-status" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <TeamleaderLiveStatus />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/team-vacation-overview" 
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <TeamVacationOverview />
                  </ProtectedRoute>
                } 
              />
              
              {/* Agent Routes */}
              <Route
                path="/neuigkeiten"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <Neuigkeiten />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/vacation-request"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <VacationRequest />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sick-request"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <SickRequest />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/agent-schedule"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <WeeklyScheduleView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/agent-time-tracking"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <TimeTracking />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/feedback-view"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <FeedbackView />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/agent-work-history"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <WorkHistory />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-salary"
                element={
                  <ProtectedRoute allowedRoles={['agent']}>
                    <MySalary />
                  </ProtectedRoute>
                }
              />
              
              {/* Teamleader Feedback Route */}
              <Route
                path="/feedback-entry"
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <FeedbackEntry />
                  </ProtectedRoute>
                }
              />
              
              {/* Teamleader Messaging Route */}
              <Route
                path="/agent-messaging"
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <AgentMessaging />
                  </ProtectedRoute>
                }
              />
              
              {/* Teamleader Pause Management Route */}
              <Route
                path="/pause-management"
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <PauseManagement />
                  </ProtectedRoute>
                }
              />
              
              {/* Teamleader Salary Overview Route */}
              <Route
                path="/salary-overview"
                element={
                  <ProtectedRoute allowedRoles={['teamleader']}>
                    <SalaryOverview />
                  </ProtectedRoute>
                }
              />
              
              {/* WMF Routes */}
              <Route
                path="/wmf/project/:projectId"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <ProjectDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wmf/project/:projectId/shift-planning"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <ShiftPlanning />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wmf/project/:projectId/live-status"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <LiveStatus />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wmf/project/:projectId/forecast"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <Forecast />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wmf/project/:projectId/absences"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <Absences />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wmf/project/:projectId/agent-work-history"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <AgentWorkHistory />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wmf/project/:projectId/vacations"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <VacationManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wmf/project/:projectId/time-tracking-management"
                element={
                  <ProtectedRoute allowedRoles={['wmf', 'hr']}>
                    <TimeTrackingManagement />
                  </ProtectedRoute>
                }
              />
              
              {/* Settings Routes */}
              <Route
                path="/settings/change-password"
                element={
                  <ProtectedRoute>
                    <ChangePassword />
                  </ProtectedRoute>
                }
              />
              
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
};

export default App;
