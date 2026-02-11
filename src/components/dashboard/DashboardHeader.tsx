import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, User, Settings, LogOut, Moon, Sun } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "next-themes";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
export function DashboardHeader() {
  const {
    profile,
    signOut
  } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const {
    theme,
    setTheme
  } = useTheme();
  const [mounted, setMounted] = useState(false);
  const navigate = useNavigate();

  // Prevent hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  // Fetch unread notifications count
  useEffect(() => {
    const fetchUnreadCount = async () => {
      if (!profile?.id) return;
      const {
        count,
        error
      } = await supabase.from('notifications').select('*', {
        count: 'exact',
        head: true
      }).eq('agent_id', profile.id).eq('read', false);
      if (!error && count !== null) {
        setUnreadCount(count);
      }
    };
    fetchUnreadCount();
    const channel = supabase.channel('notifications-changes').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'notifications',
      filter: `agent_id=eq.${profile?.id}`
    }, () => {
      fetchUnreadCount();
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);
  const getInitials = (name: string) => {
    return name.split(' ').map(word => word[0]).join('').toUpperCase().slice(0, 2);
  };
  return <header className="h-14 sm:h-16 border-b border-border bg-card px-3 sm:px-4 lg:px-6 flex items-center justify-between">
      <div className="flex items-center space-x-2 sm:space-x-4 flex-1">
        {/* Brand Logo */}
        <div className="flex items-center space-x-2">
          
          <div className="hidden xs:block">
            <h2 className="text-sm sm:text-lg font-extrabold bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
              <span className="tracking-widest font-normal">FLINE.</span>Cloud
            </h2>
          </div>
        </div>
      </div>

      <div className="flex items-center space-x-1 sm:space-x-3">
        {/* Dark Mode Toggle */}
        {mounted && <Button variant="ghost" size="icon" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="h-9 w-9">
            {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>}

        {/* Notifications Bell - Desktop only, mobile has it in bottom nav */}
        <Button variant="ghost" size="icon" className="hidden sm:flex relative h-9 w-9" onClick={() => navigate("/neuigkeiten")}>
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center font-medium">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>}
        </Button>

        {/* User Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-9 w-9 rounded-full p-0">
              <Avatar className="h-9 w-9">
                <AvatarFallback className="bg-gradient-primary text-primary-foreground text-xs">
                  {profile?.name ? getInitials(profile.name) : "U"}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-48 sm:w-56" align="end" forceMount>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none">
                  {profile?.name || "Benutzer"}
                </p>
                <p className="text-xs leading-none text-muted-foreground capitalize">
                  {profile?.role || "Agent"}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <User className="mr-2 h-4 w-4" />
              <span>Profil</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/settings/change-password")}>
              <Settings className="mr-2 h-4 w-4" />
              <span>Einstellungen</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={signOut}>
              <LogOut className="mr-2 h-4 w-4" />
              <span>Abmelden</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>;
}