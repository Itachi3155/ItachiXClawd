import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { 
  Home, 
  Clock, 
  Calendar, 
  Briefcase, 
  Users, 
  Bell, 
  MoreHorizontal,
  MessageSquare,
  Activity,
  BarChart3,
  Wallet,
  TrendingUp,
  UtensilsCrossed
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface NavItem {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
}

// Agent navigation items
const agentMainItems: NavItem[] = [
  { title: "Home", url: "/dashboard", icon: Home },
  { title: "Zeit", url: "/agent-time-tracking", icon: Clock },
  { title: "Plan", url: "/agent-schedule", icon: Calendar },
  { title: "News", url: "/neuigkeiten", icon: Bell },
];

const agentMoreItems: NavItem[] = [
  { title: "Arbeitszeit-Verlauf", url: "/agent-work-history", icon: TrendingUp },
  { title: "Urlaub beantragen", url: "/vacation-request", icon: Briefcase },
  { title: "Krankmeldung", url: "/sick-request", icon: Activity },
  { title: "Mein Feedback", url: "/feedback-view", icon: MessageSquare },
  { title: "Gehalt", url: "/my-salary", icon: Wallet },
];

// Teamleader navigation items
const teamleaderMainItems: NavItem[] = [
  { title: "Home", url: "/dashboard", icon: Home },
  { title: "Team", url: "/team-overview", icon: Users },
  { title: "Zeit", url: "/teamleader-time-tracking", icon: Clock },
  { title: "Live", url: "/teamleader-live-status", icon: Activity },
];

const teamleaderMoreItems: NavItem[] = [
  { title: "Feedback eingeben", url: "/feedback-entry", icon: MessageSquare },
  { title: "Pausenverwaltung", url: "/pause-management", icon: UtensilsCrossed },
  { title: "Nachrichten", url: "/agent-messaging", icon: Bell },
  { title: "Lohn", url: "/salary-overview", icon: Wallet },
];

// HR navigation items
const hrMainItems: NavItem[] = [
  { title: "Home", url: "/dashboard", icon: Home },
  { title: "Projekte", url: "/project-overview", icon: Briefcase },
  { title: "Agenten", url: "/all-agents", icon: Users },
  { title: "Stats", url: "/statistics", icon: BarChart3 },
];

const hrMoreItems: NavItem[] = [
  { title: "Arbeitszeit Global", url: "/hr-time-tracking", icon: Clock },
  { title: "Projekt verwalten", url: "/hr-management", icon: Users },
  { title: "Urlaubsantraege", url: "/vacation-requests", icon: Briefcase },
];

// WMF navigation items
const wmfMainItems: NavItem[] = [
  { title: "Home", url: "/dashboard", icon: Home },
];

const wmfMoreItems: NavItem[] = [];

export function MobileBottomNav() {
  const { userRole, profile } = useAuth();
  const location = useLocation();
  const currentPath = location.pathname;
  const [unreadCount, setUnreadCount] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Fetch unread notifications count
  useEffect(() => {
    const fetchUnreadCount = async () => {
      if (!profile?.id) return;
      
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('agent_id', profile.id)
        .eq('read', false);
      
      if (!error && count !== null) {
        setUnreadCount(count);
      }
    };

    fetchUnreadCount();

    const channel = supabase
      .channel('mobile-nav-notifications')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `agent_id=eq.${profile?.id}`
        },
        () => {
          fetchUnreadCount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  const getNavItems = () => {
    switch (userRole) {
      case "teamleader":
        return { main: teamleaderMainItems, more: teamleaderMoreItems };
      case "hr":
        return { main: hrMainItems, more: hrMoreItems };
      case "wmf":
        return { main: wmfMainItems, more: wmfMoreItems };
      default:
        return { main: agentMainItems, more: agentMoreItems };
    }
  };

  const { main: mainItems, more: moreItems } = getNavItems();
  const hasMoreItems = moreItems.length > 0;

  const isActive = (path: string) => currentPath === path;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur-lg sm:hidden safe-area-inset-bottom">
      <div className="flex items-center justify-around h-16 px-2">
        {mainItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.url);
          const isNews = item.url === "/neuigkeiten";
          
          return (
            <NavLink
              key={item.url}
              to={item.url}
              className={cn(
                "flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors relative",
                active 
                  ? "text-primary" 
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <div className="relative">
                <Icon className={cn("h-5 w-5", active && "scale-110")} />
                {isNews && unreadCount > 0 && (
                  <span className="absolute -top-1 -right-2 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center font-medium">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </div>
              <span className={cn(
                "text-[10px] mt-1 font-medium",
                active && "text-primary"
              )}>
                {item.title}
              </span>
              {active && (
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-primary rounded-full" />
              )}
            </NavLink>
          );
        })}

        {hasMoreItems && (
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <button
                className={cn(
                  "flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors",
                  "text-muted-foreground hover:text-foreground"
                )}
              >
                <MoreHorizontal className="h-5 w-5" />
                <span className="text-[10px] mt-1 font-medium">Mehr</span>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="h-auto max-h-[70vh] rounded-t-2xl">
              <SheetHeader className="pb-4">
                <SheetTitle className="text-left">Weitere Optionen</SheetTitle>
              </SheetHeader>
              <div className="grid grid-cols-3 gap-4 pb-8">
                {moreItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.url);
                  
                  return (
                    <NavLink
                      key={item.url}
                      to={item.url}
                      onClick={() => setSheetOpen(false)}
                      className={cn(
                        "flex flex-col items-center justify-center p-4 rounded-xl transition-colors",
                        active 
                          ? "bg-primary/10 text-primary" 
                          : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="h-6 w-6 mb-2" />
                      <span className="text-xs font-medium text-center leading-tight">
                        {item.title}
                      </span>
                    </NavLink>
                  );
                })}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </div>
    </nav>
  );
}