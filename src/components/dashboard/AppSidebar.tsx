import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { BarChart3, Calendar, Home, Users, Briefcase, LogOut, Clock, MessageSquare, Mail, TrendingUp, Activity, Bell, UtensilsCrossed, HeartPulse, Wallet, Palmtree } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";

// Agent navigation - organized by workflow priority
const agentItems = [
// Core Dashboard
{
  title: "Dashboard",
  url: "/dashboard",
  icon: Home,
  group: "Übersicht"
}, {
  title: "Neuigkeiten",
  url: "/neuigkeiten",
  icon: Bell,
  group: "Übersicht"
},
// Daily Work
{
  title: "Zeiterfassung",
  url: "/agent-time-tracking",
  icon: Clock,
  group: "Arbeit"
}, {
  title: "Arbeitszeit-Übersicht",
  url: "/agent-work-history",
  icon: TrendingUp,
  group: "Arbeit"
}, {
  title: "Mein Dienstplan",
  url: "/agent-schedule",
  icon: Calendar,
  group: "Arbeit"
}, {
  title: "Mein Feedback",
  url: "/feedback-view",
  icon: MessageSquare,
  group: "Arbeit"
},
// Personal Management
{
  title: "Urlaub beantragen",
  url: "/vacation-request",
  icon: Briefcase,
  group: "Persönlich"
}, {
  title: "Krankmeldung",
  url: "/sick-request",
  icon: HeartPulse,
  group: "Persönlich"
}, {
  title: "Gehalt",
  url: "/my-salary",
  icon: Wallet,
  group: "Persönlich"
}];

// Teamleader navigation - organized by management areas
const teamLeaderItems = [
// Overview & Analytics
{
  title: "Dashboard",
  url: "/dashboard",
  icon: Home,
  group: "Übersicht"
}, {
  title: "Team",
  url: "/team-overview",
  icon: Users,
  group: "Übersicht"
},
// Real-time Management
{
  title: "Arbeitszeit Live",
  url: "/teamleader-time-tracking",
  icon: Clock,
  group: "Live Management"
}, {
  title: "Live Status",
  url: "/teamleader-live-status",
  icon: Activity,
  group: "Live Management"
},
// Planning & Data Entry
{
  title: "Feedback eingeben",
  url: "/feedback-entry",
  icon: MessageSquare,
  group: "Planung & Eingabe"
}, {
  title: "Pausenverwaltung",
  url: "/pause-management",
  icon: UtensilsCrossed,
  group: "Planung & Eingabe"
}, {
  title: "Nachrichten",
  url: "/agent-messaging",
  icon: Mail,
  group: "Planung & Eingabe"
}, {
  title: "Team-Urlaub",
  url: "/team-vacation-overview",
  icon: Palmtree,
  group: "Planung & Eingabe"
}, {
  title: "Lohn",
  url: "/salary-overview",
  icon: Wallet,
  group: "Finanzen"
}];

// HR navigation - organized by responsibility scope
const hrItems = [
// Strategic Overview
{
  title: "Dashboard",
  url: "/dashboard",
  icon: Home,
  group: "Übersicht"
}, {
  title: "Projekt Übersicht",
  url: "/project-overview",
  icon: Briefcase,
  group: "Übersicht"
}, {
  title: "Alle Agenten",
  url: "/all-agents",
  icon: Users,
  group: "Übersicht"
}, {
  title: "Statistiken",
  url: "/statistics",
  icon: BarChart3,
  group: "Übersicht"
},
// Global Management
{
  title: "Arbeitszeit Global",
  url: "/hr-time-tracking",
  icon: Clock,
  group: "Global Management"
},
// Administration
{
  title: "Projekt verwalten",
  url: "/hr-management",
  icon: Users,
  group: "Administration"
}, {
  title: "Urlaubsanträge",
  url: "/vacation-requests",
  icon: Briefcase,
  group: "Administration"
}];

// WMF navigation - Workforce Management & Forecast
const wmfItems = [{
  title: "Dashboard",
  url: "/dashboard",
  icon: Home,
  group: "Übersicht"
}];
export function AppSidebar() {
  const {
    state
  } = useSidebar();
  const location = useLocation();
  const currentPath = location.pathname;
  const collapsed = state === "collapsed";
  const {
    userRole,
    signOut,
    profile
  } = useAuth();
  const getMenuItems = () => {
    if (userRole === "teamleader") {
      return teamLeaderItems;
    } else if (userRole === "hr") {
      return hrItems;
    } else if (userRole === "wmf") {
      return wmfItems;
    } else {
      return agentItems;
    }
  };
  const menuItems = getMenuItems();

  // Group items by their group property
  const groupedItems = menuItems.reduce((acc, item) => {
    const group = item.group || "Navigation";
    if (!acc[group]) {
      acc[group] = [];
    }
    acc[group].push(item);
    return acc;
  }, {} as Record<string, typeof menuItems>);
  const isActive = (path: string) => currentPath === path;
  const getNavCls = ({
    isActive
  }: {
    isActive: boolean;
  }) => isActive ? "bg-primary/20 text-primary border-r-2 border-primary font-medium" : "hover:bg-muted/50 text-muted-foreground hover:text-foreground";
  return <Sidebar className={`${collapsed ? "w-14" : "w-64"} border-r border-border bg-card transition-all duration-300`} collapsible="icon">
      <SidebarContent className="p-0">
        {/* Logo/Brand */}
        <div className={`border-b border-border ${collapsed ? "p-2" : "p-4"}`}>
          {!collapsed && <div className="flex items-center space-x-2">
              <img src="/assets/new-logo.png" alt="Fline.Cloud Logo" className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full object-cover shadow-md" />
              <div>
                <h2 className="text-lg bg-gradient-to-r from-blue-500 via-fuchsia-500 to-pink-500 bg-clip-text text-transparent text-left">
                  <span className="font-light tracking-wide">FLINE </span><span className="font-bold">Cloud</span>
                </h2>
                
              </div>
            </div>}
          {collapsed && <img src="/assets/new-logo.png" alt="Fline.Cloud Logo" className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full object-cover shadow-md mx-auto" />}
        </div>

        {Object.entries(groupedItems).map(([groupName, items]) => <SidebarGroup key={groupName} className="px-3 py-2">
            <SidebarGroupLabel className={collapsed ? "sr-only" : "text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2"}>
              {groupName}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="space-y-1">
                {items.map(item => <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild>
                      <NavLink to={item.url} end className={({
                  isActive
                }) => `
                          ${getNavCls({
                  isActive
                })}
                          flex items-center p-3 rounded-lg transition-all duration-200
                          ${collapsed ? "justify-center" : ""}
                        `}>
                        <item.icon className={`h-5 w-5 ${collapsed ? "" : "mr-3"} flex-shrink-0`} />
                        {!collapsed && <span className="font-medium truncate">{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>)}

        {/* User info & logout */}
        <div className="mt-auto p-3 border-t border-border">
          {!collapsed && profile && <div className="mb-3 p-2">
              <p className="text-sm font-medium">{profile.name}</p>
              <p className="text-xs text-muted-foreground capitalize">{profile.role}</p>
            </div>}
          <SidebarMenuButton asChild>
            <button onClick={signOut} className="w-full flex items-center p-3 rounded-lg hover:bg-destructive/10 hover:text-destructive transition-all duration-200">
              <LogOut className={`h-5 w-5 ${collapsed ? "" : "mr-3"}`} />
              {!collapsed && <span>Abmelden</span>}
            </button>
          </SidebarMenuButton>
        </div>
      </SidebarContent>

      {/* Toggle button */}
      <SidebarTrigger className="absolute -right-3 top-6 bg-card border border-border rounded-full p-1 shadow-md hover:shadow-lg transition-all duration-200" />
    </Sidebar>;
}