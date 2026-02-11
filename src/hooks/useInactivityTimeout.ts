import { useEffect, useRef, useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

interface UseInactivityTimeoutOptions {
  timeoutMinutes?: number;
  warningMinutes?: number;
  onTimeout: () => void;
  enabled?: boolean;
}

const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
const THROTTLE_MS = 10000; // 10 seconds
const WORK_SESSION_CHECK_INTERVAL = 60000; // 60 seconds
const STORAGE_KEY = 'lastActivityTimestamp';

export function useInactivityTimeout({
  timeoutMinutes = 30,
  warningMinutes = 5,
  onTimeout,
  enabled = true,
}: UseInactivityTimeoutOptions) {
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const warningTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const workSessionCheckRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const throttleRef = useRef<number>(0);
  const isExemptRef = useRef<boolean>(false);
  const [showWarning, setShowWarning] = useState(false);
  const warningShownRef = useRef<boolean>(false);
  const toastIdRef = useRef<string | null>(null);

  const timeoutMs = timeoutMinutes * 60 * 1000;
  const warningMs = (timeoutMinutes - warningMinutes) * 60 * 1000;

  // Check if work session is active (exempt from logout)
  const checkWorkSessionStatus = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        isExemptRef.current = false;
        return;
      }

      // Get user's internal ID
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', session.user.id)
        .maybeSingle();

      if (!userData?.id) {
        isExemptRef.current = false;
        return;
      }

      // Check for active work session
      const { data: workSession } = await supabase.rpc('get_current_work_session', {
        agent_user_id: userData.id
      });

      if (workSession && workSession.length > 0) {
        const status = workSession[0].status;
        isExemptRef.current = ['working', 'pause_small', 'pause_large'].includes(status);
      } else {
        isExemptRef.current = false;
      }
    } catch (error) {
      console.error('Error checking work session status:', error);
      isExemptRef.current = false;
    }
  }, []);

  // Reset the inactivity timer
  const resetTimer = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    localStorage.setItem(STORAGE_KEY, now.toString());
    warningShownRef.current = false;
    setShowWarning(false);

    // Clear existing timers
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    if (warningTimeoutRef.current) {
      clearTimeout(warningTimeoutRef.current);
    }

    // Set warning timer
    warningTimeoutRef.current = setTimeout(() => {
      if (!isExemptRef.current && !warningShownRef.current) {
        warningShownRef.current = true;
        setShowWarning(true);
        
        const { dismiss } = toast({
          title: "Inaktivitaet erkannt",
          description: `Du wirst in ${warningMinutes} Minuten automatisch abgemeldet. Klicke irgendwo oder bewege die Maus um aktiv zu bleiben.`,
          duration: warningMinutes * 60 * 1000,
        });
        
        toastIdRef.current = 'inactivity-warning';
      }
    }, warningMs);

    // Set logout timer
    timeoutRef.current = setTimeout(() => {
      if (!isExemptRef.current) {
        console.log('Inactivity timeout reached, logging out...');
        onTimeout();
      } else {
        // If exempt, reset the timer
        resetTimer();
      }
    }, timeoutMs);
  }, [timeoutMs, warningMs, warningMinutes, onTimeout]);

  // Handle activity events with throttling
  const handleActivity = useCallback(() => {
    const now = Date.now();
    if (now - throttleRef.current < THROTTLE_MS) {
      return;
    }
    throttleRef.current = now;
    resetTimer();
  }, [resetTimer]);

  // Stay active button handler
  const stayActive = useCallback(() => {
    resetTimer();
    setShowWarning(false);
  }, [resetTimer]);

  // Check localStorage for activity from other tabs
  const checkStoredActivity = useCallback(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const storedTime = parseInt(stored, 10);
      const now = Date.now();
      const elapsed = now - storedTime;
      
      // If stored time is more recent than our last activity, use it
      if (storedTime > lastActivityRef.current) {
        lastActivityRef.current = storedTime;
      }
      
      // Check if we should have timed out
      if (elapsed >= timeoutMs && !isExemptRef.current) {
        onTimeout();
      }
    }
  }, [timeoutMs, onTimeout]);

  useEffect(() => {
    if (!enabled) return;

    // Initial setup
    resetTimer();
    checkWorkSessionStatus();

    // Add activity event listeners
    ACTIVITY_EVENTS.forEach((event) => {
      window.addEventListener(event, handleActivity, { passive: true });
    });

    // Storage event for cross-tab synchronization
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        const newTime = parseInt(e.newValue, 10);
        if (newTime > lastActivityRef.current) {
          lastActivityRef.current = newTime;
          resetTimer();
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);

    // Periodic work session check
    workSessionCheckRef.current = setInterval(checkWorkSessionStatus, WORK_SESSION_CHECK_INTERVAL);

    // Check stored activity on mount and periodically
    checkStoredActivity();
    const storedActivityCheckInterval = setInterval(checkStoredActivity, 60000);

    return () => {
      // Cleanup event listeners
      ACTIVITY_EVENTS.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      window.removeEventListener('storage', handleStorageChange);

      // Clear all timers
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
      if (workSessionCheckRef.current) clearInterval(workSessionCheckRef.current);
      clearInterval(storedActivityCheckInterval);
    };
  }, [enabled, handleActivity, resetTimer, checkWorkSessionStatus, checkStoredActivity]);

  return { showWarning, stayActive };
}
