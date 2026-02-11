import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';

type UserRole = 'hr' | 'teamleader' | 'agent' | 'wmf';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: any | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signUp: (email: string, password: string, name: string, role: UserRole) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  userRole: UserRole | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<UserRole | null>(null);

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        console.log('Auth state changed:', event, session?.user?.email);
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          // Prefer role from auth metadata to avoid profiles RLS issues
          const metaRole = (session.user.user_metadata as any)?.role;
          if (metaRole) {
            // Map metadata role to frontend format (DB uses uppercase, frontend uses lowercase)
            const mappedMetaRole = metaRole === 'HR' ? 'hr' : 
                                  metaRole === 'TEAMLEADER' ? 'teamleader' : 
                                  metaRole === 'WMF' ? 'wmf' :
                                  metaRole === 'AGENT' ? 'agent' :
                                  metaRole.toLowerCase(); // fallback for already lowercase
            setUserRole(mappedMetaRole as UserRole);
          }

          // Defer profile loading to avoid deadlock
          setTimeout(() => {
            fetchUserProfile(session.user.id);
          }, 0);
        } else {
          setProfile(null);
          setUserRole(null);
        }
        
        setLoading(false);
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      console.log('Initial session check:', session?.user?.email);
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        const metaRole = (session.user.user_metadata as any)?.role;
        if (metaRole) {
          // Map metadata role to frontend format (DB uses uppercase, frontend uses lowercase)
          const mappedMetaRole = metaRole === 'HR' ? 'hr' : 
                                metaRole === 'TEAMLEADER' ? 'teamleader' : 
                                metaRole === 'WMF' ? 'wmf' :
                                metaRole === 'AGENT' ? 'agent' :
                                metaRole.toLowerCase(); // fallback for already lowercase
          setUserRole(mappedMetaRole as UserRole);
        }

        setTimeout(() => {
          fetchUserProfile(session.user.id);
        }, 0);
      }
      
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserProfile = async (userId: string) => {
    try {
      const { data: userData, error } = await supabase
        .from('users')
        .select('*')
        .eq('auth_user_id', userId)
        .maybeSingle();
      
      if (error && (error as any).code !== 'PGRST116') {
        console.error('Error fetching user:', error);
      } else if (userData) {
        setProfile(userData);
        // Map role from new enum to old format for compatibility
        const mappedRole = userData.role === 'HR' ? 'hr' : 
                          userData.role === 'TEAMLEADER' ? 'teamleader' : 
                          userData.role === 'WMF' ? 'wmf' :
                          'agent';
        setUserRole(mappedRole as UserRole);
      }
    } catch (error) {
      console.error('Error in user fetch:', error);
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      
      if (error) {
        toast({
          title: "Anmeldung fehlgeschlagen",
          description: error.message,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Erfolgreich angemeldet",
          description: "Willkommen zurück!",
        });
      }
      
      return { error };
    } catch (error: any) {
      toast({
        title: "Anmeldung fehlgeschlagen",
        description: "Ein unerwarteter Fehler ist aufgetreten.",
        variant: "destructive",
      });
      return { error };
    }
  };

  const signUp = async (email: string, password: string, name: string, role: UserRole) => {
    try {
      const redirectUrl = `${window.location.origin}/`;
      
      // Map old role format to new enum
      const mappedRole = role === 'hr' ? 'HR' : 
                        role === 'teamleader' ? 'TEAMLEADER' : 
                        role === 'wmf' ? 'WMF' :
                        'AGENT';
      
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            name,
            role: mappedRole,
          },
        },
      });
      
      if (error) {
        if (error.message.includes('already registered')) {
          toast({
            title: "Registrierung fehlgeschlagen",
            description: "Diese E-Mail-Adresse ist bereits registriert.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Registrierung fehlgeschlagen",
            description: error.message,
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: "Registrierung erfolgreich",
          description: "Bitte bestätigen Sie Ihre E-Mail-Adresse.",
        });
      }
      
      return { error };
    } catch (error: any) {
      toast({
        title: "Registrierung fehlgeschlagen",
        description: "Ein unerwarteter Fehler ist aufgetreten.",
        variant: "destructive",
      });
      return { error };
    }
  };

  const signOut = async () => {
    try {
      // Try global sign out first
      const { error } = await supabase.auth.signOut();
      
      // If error is session-related, it's not a real problem - user is already logged out
      if (error && (
        error.message?.includes('session_not_found') || 
        error.message?.includes('Session not found') ||
        error.status === 403 ||
        error.status === 400
      )) {
        console.log('Session already ended, proceeding with local logout');
      } else if (error) {
        // For other unexpected errors, try local logout as fallback
        console.error('Global logout failed, trying local logout:', error);
        await supabase.auth.signOut({ scope: 'local' });
      }
    } catch (error) {
      // If global logout completely fails, try local logout
      console.log('Global logout threw error, using local logout:', error);
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch (localError) {
        console.log('Local logout also failed, but continuing with state cleanup:', localError);
      }
    }
    
    // Always clear local state and show success - user should always be logged out
    setSession(null);
    setUser(null);
    setProfile(null);
    setUserRole(null);
    
    toast({
      title: "Erfolgreich abgemeldet",
      description: "Bis bald!",
    });
  };

  // Inactivity timeout - only enabled when user is logged in
  useInactivityTimeout({
    timeoutMinutes: 30,
    warningMinutes: 5,
    onTimeout: signOut,
    enabled: !!user,
  });

  const value = {
    user,
    session,
    profile,
    loading,
    signIn,
    signUp,
    signOut,
    userRole,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}