import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell, BellOff, Clock, Users, TrendingUp, Calendar, Trash2, X, CheckCircle } from "lucide-react";
import { ScreenshotButton } from "@/components/screenshot/ScreenshotButton";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
  created_by_name: string;
  created_by_role: string;
}

const Neuigkeiten: React.FC = () => {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  // Fetch notifications
  const fetchNotifications = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching notifications:', error);
        toast({
          title: "Fehler beim Laden",
          description: "Benachrichtigungen konnten nicht geladen werden.",
          variant: "destructive"
        });
        return;
      }

      setNotifications(data || []);
      setUnreadCount(data?.filter(n => !n.read).length || 0);
    } catch (error) {
      console.error('Error in fetchNotifications:', error);
    } finally {
      setLoading(false);
    }
  };

  // Mark notification as read
  const markAsRead = async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', notificationId);

      if (error) {
        console.error('Error marking notification as read:', error);
        return;
      }

      setNotifications(prev => 
        prev.map(n => n.id === notificationId ? { ...n, read: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error in markAsRead:', error);
    }
  };

  // Delete notification
  const deleteNotification = async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', notificationId);

      if (error) {
        console.error('Error deleting notification:', error);
        toast({
          title: "Fehler beim Löschen",
          description: "Benachrichtigung konnte nicht gelöscht werden.",
          variant: "destructive"
        });
        return;
      }

      const wasUnread = notifications.find(n => n.id === notificationId)?.read === false;
      setNotifications(prev => prev.filter(n => n.id !== notificationId));
      if (wasUnread) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }

      toast({
        title: "Gelöscht",
        description: "Benachrichtigung wurde gelöscht.",
      });
    } catch (error) {
      console.error('Error in deleteNotification:', error);
    }
  };

  // Delete all notifications
  const deleteAllNotifications = async () => {
    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .in('id', notifications.map(n => n.id));

      if (error) {
        console.error('Error deleting all notifications:', error);
        toast({
          title: "Fehler beim Löschen",
          description: "Benachrichtigungen konnten nicht gelöscht werden.",
          variant: "destructive"
        });
        return;
      }

      setNotifications([]);
      setUnreadCount(0);

      toast({
        title: "Alle gelöscht",
        description: "Alle Benachrichtigungen wurden gelöscht.",
      });
    } catch (error) {
      console.error('Error in deleteAllNotifications:', error);
    }
  };

  // Get notification icon based on type
  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'sales_added':
        return <TrendingUp className="h-5 w-5" />;
      case 'vacation_approved':
        return <Calendar className="h-5 w-5" />;
      case 'vacation_rejected':
        return <Calendar className="h-5 w-5" />;
      case 'working_hours_updated':
        return <Clock className="h-5 w-5" />;
      default:
        return <Bell className="h-5 w-5" />;
    }
  };

  // Get notification color based on type
  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'sales_added':
        return 'text-emerald-600 bg-emerald-50 border-emerald-200';
      case 'vacation_approved':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'vacation_rejected':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'working_hours_updated':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  // Parse message to show proper category - now handled by backend
  const parseMessage = (message: string) => {
    // Backend now sends correct category, no need to modify
    return message;
  };

  useEffect(() => {
    fetchNotifications();

    // Set up real-time subscription for new notifications
    const channel = supabase
      .channel('notifications-updates')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications'
        },
        (payload) => {
          console.log('New notification received:', payload);
          const newNotification = payload.new as Notification;
          setNotifications(prev => [newNotification, ...prev]);
          setUnreadCount(prev => prev + 1);
          
          // Show toast for new notification
          toast({
            title: newNotification.title,
            description: parseMessage(newNotification.message),
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, toast]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Neuigkeiten</h1>
            <p className="text-muted-foreground">Alle Änderungen an deinen Daten</p>
          </div>
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          icon={Bell}
          title="Neuigkeiten"
          subtitle={`Alle Änderungen an deinen Daten${unreadCount > 0 ? ` – ${unreadCount} ungelesen` : ''}`}
        >
          <ScreenshotButton />
          {notifications.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm" className="bg-transparent hover:bg-white/10 text-primary-foreground border-0">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Alle löschen
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-card border border-border/50">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-foreground">Alle Benachrichtigungen löschen?</AlertDialogTitle>
                  <AlertDialogDescription className="text-muted-foreground">
                    Diese Aktion kann nicht rückgängig gemacht werden. Alle Benachrichtigungen werden dauerhaft gelöscht.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="border-border">Abbrechen</AlertDialogCancel>
                  <AlertDialogAction 
                    onClick={deleteAllNotifications}
                    className="bg-destructive text-destructive-foreground"
                  >
                    Alle löschen
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </AgentPageHeader>

        <div className="space-y-4">
          {notifications.length === 0 ? (
            <div className="text-center py-16 rounded-xl bg-gradient-to-br from-slate-50/50 via-slate-50/30 to-slate-50/50 dark:from-slate-800/50 dark:via-slate-800/30 dark:to-slate-800/50 border border-border/50 shadow-lg">
              <div className="p-4 rounded-full bg-gradient-to-br from-blue-500/10 to-purple-500/10 w-20 h-20 flex items-center justify-center mx-auto mb-6">
                <Bell className="h-10 w-10 text-blue-600 dark:text-blue-400" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-3">Keine Neuigkeiten</h3>
              <p className="text-muted-foreground">Noch keine Benachrichtigungen vorhanden.</p>
            </div>
          ) : (
            notifications.map((notification) => (
              <div 
                key={notification.id} 
                className={`relative group transition-all duration-300 hover:scale-[1.01] hover:shadow-xl rounded-xl border border-border/50 shadow-lg bg-gradient-to-br from-background via-card to-background/95 backdrop-blur-sm p-4 ${
                  !notification.read 
                    ? 'border-l-4 border-l-blue-500 shadow-blue-500/10' 
                    : 'opacity-80 hover:opacity-100'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 rounded-xl bg-gradient-to-br from-blue-500/10 to-purple-500/10 shadow-sm">
                      {getNotificationIcon(notification.type)}
                    </div>
                    <div>
                      <h3 className="font-bold text-lg text-foreground mb-1">{notification.title}</h3>
                      <div className="flex items-center space-x-2">
                        <Badge 
                          variant={notification.created_by_role === 'HR' ? 'default' : 'secondary'}
                          className="text-xs font-semibold px-2 py-0.5"
                        >
                          {notification.created_by_role === 'HR' ? 'HR' : 
                           notification.created_by_role === 'TEAMLEADER' ? 'Teamleiter' : 
                           notification.created_by_role}
                        </Badge>
                        <div className="flex items-center space-x-1">
                          <Users className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm text-muted-foreground font-medium">
                            {notification.created_by_name}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  {/* Actions */}
                  <div className="flex items-center space-x-2">
                    {!notification.read && (
                      <Badge className="text-xs animate-pulse bg-gradient-to-r from-blue-500 to-purple-500 text-white border-0">
                        Neu
                      </Badge>
                    )}
                    <div className="flex items-center space-x-1 bg-gradient-to-r from-slate-50/50 to-slate-100/50 dark:from-slate-800/50 dark:to-slate-700/50 px-2 py-1 rounded-lg">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground font-mono">
                        {format(new Date(notification.created_at), 'dd.MM.yyyy HH:mm', { locale: de })}
                      </span>
                    </div>
                    
                    {/* Delete button */}
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="opacity-0 group-hover:opacity-100 transition-all duration-200 h-9 w-9 p-0 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="bg-card border border-border/50">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="text-foreground">Benachrichtigung löschen?</AlertDialogTitle>
                          <AlertDialogDescription className="text-muted-foreground">
                            Diese Aktion kann nicht rückgängig gemacht werden. Die Benachrichtigung wird dauerhaft gelöscht.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="border-border">Abbrechen</AlertDialogCancel>
                          <AlertDialogAction 
                            onClick={() => deleteNotification(notification.id)}
                            className="bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white border-0"
                          >
                            Löschen
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>

                {/* Message */}
                <div className="pl-12 mt-3">
                  <div className="bg-card/90 border border-border p-3 rounded-lg shadow-sm backdrop-blur-sm">
                    <p className="text-foreground leading-relaxed text-sm font-medium whitespace-pre-line">
                      {notification.message}
                    </p>
                  </div>
                  
                  {/* Mark as read button for unread notifications */}
                  {!notification.read && (
                    <Button 
                      onClick={() => markAsRead(notification.id)}
                      variant="outline" 
                      size="sm" 
                      className="mt-3 text-xs hover:bg-gradient-to-r hover:from-blue-50 hover:to-purple-50 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20 border-border/50 transition-all duration-200"
                    >
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Als gelesen markieren
                    </Button>
                  )}
                </div>

                {/* Read indicator */}
                {notification.read && (
                  <div className="absolute top-4 right-4 w-3 h-3 bg-gradient-to-r from-green-400 to-green-500 rounded-full shadow-sm opacity-60"></div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Neuigkeiten;