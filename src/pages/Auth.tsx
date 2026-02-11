import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Lock, Mail, Clock, Calendar, Plane, MessageSquare, Bell, Eye, EyeOff, HeartPulse, Wallet, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import flineLogo from "@/assets/fline-logo-new.png";

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 Minuten
const STORAGE_KEY = "login_attempts";

interface LoginAttempts {
  count: number;
  lastAttempt: number;
  lockedUntil: number | null;
}

function getLoginAttempts(): LoginAttempts {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    // Ignore parse errors
  }
  return { count: 0, lastAttempt: 0, lockedUntil: null };
}

function setLoginAttempts(attempts: LoginAttempts): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(attempts));
}

function clearLoginAttempts(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockTimeRemaining, setLockTimeRemaining] = useState(0);
  const [attemptsRemaining, setAttemptsRemaining] = useState(MAX_ATTEMPTS);
  const navigate = useNavigate();
  const {
    signIn,
    user,
    loading: authLoading
  } = useAuth();

  // Check lock status on mount and update timer
  useEffect(() => {
    const checkLockStatus = () => {
      const attempts = getLoginAttempts();
      
      if (attempts.lockedUntil && Date.now() < attempts.lockedUntil) {
        setIsLocked(true);
        setLockTimeRemaining(Math.ceil((attempts.lockedUntil - Date.now()) / 1000));
      } else if (attempts.lockedUntil && Date.now() >= attempts.lockedUntil) {
        // Lock expired, reset
        clearLoginAttempts();
        setIsLocked(false);
        setAttemptsRemaining(MAX_ATTEMPTS);
      } else {
        setIsLocked(false);
        setAttemptsRemaining(MAX_ATTEMPTS - attempts.count);
      }
    };

    checkLockStatus();
    const interval = setInterval(checkLockStatus, 1000);
    return () => clearInterval(interval);
  }, []);

  // Redirect if already logged in
  if (user && !authLoading) {
    navigate("/dashboard");
    return null;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Check if locked
    const attempts = getLoginAttempts();
    if (attempts.lockedUntil && Date.now() < attempts.lockedUntil) {
      return;
    }
    
    setLoading(true);
    const { error } = await signIn(email, password);
    
    if (!error) {
      // Success - clear attempts
      clearLoginAttempts();
      navigate("/dashboard");
    } else {
      // Failed attempt
      const newAttempts: LoginAttempts = {
        count: attempts.count + 1,
        lastAttempt: Date.now(),
        lockedUntil: null
      };
      
      if (newAttempts.count >= MAX_ATTEMPTS) {
        newAttempts.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
        setIsLocked(true);
        setLockTimeRemaining(Math.ceil(LOCKOUT_DURATION_MS / 1000));
      }
      
      setLoginAttempts(newAttempts);
      setAttemptsRemaining(MAX_ATTEMPTS - newAttempts.count);
    }
    
    setLoading(false);
  };

  const formatTimeRemaining = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };
  return <div className="min-h-screen flex">
      {/* Left side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-primary via-primary/90 to-accent">
        {/* Lightweight animated background elements */}
        <div className="absolute inset-0">
          <div className="absolute top-20 left-10 w-72 h-72 bg-white/10 rounded-full blur-3xl animate-float" />
          <div className="absolute bottom-32 right-20 w-96 h-96 bg-accent/20 rounded-full blur-3xl animate-float-delayed" />
          <div className="absolute top-1/2 left-1/3 w-48 h-48 bg-white/5 rounded-full blur-2xl animate-float-slow" />
          <div className="absolute top-10 right-10 w-32 h-32 bg-white/5 rounded-full blur-2xl animate-float-delayed" />
        </div>
        
        {/* Content */}
        <div className="relative z-10 flex flex-col justify-center px-12 pr-8 text-white">
          <div className="flex items-center gap-6 mb-10">
            <img src={flineLogo} alt="Fline Logo" className="w-32 h-32 rounded-full ring-4 ring-white/20 shadow-primary opacity-100 object-fill shrink-0" />
            <div className="min-w-0">
              <h1 className="text-6xl font-sans tracking-tight">
                <span className="font-semibold">FLINE </span><span className="font-bold">Cloud</span>
              </h1>
              <p className="text-white text-sm mt-1 tracking-wide">A People's Company for the People!</p>
            </div>
          </div>
          
          <div className="space-y-4 mt-8">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-medium">Zeiterfassung</h3>
                <p className="text-white/70 text-sm">Stempel dich ein und tracke deine Arbeitszeiten</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-medium">Schichtplan</h3>
                <p className="text-white/70 text-sm">Sieh deine geplanten Schichten und Arbeitszeiten</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <Plane className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-medium">Urlaub</h3>
                <p className="text-white/70 text-sm">Beantrage Urlaub und verfolge den Status</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-medium">Feedback</h3>
                <p className="text-white/70 text-sm">Erhalte Rückmeldung von deinem Teamleiter</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <HeartPulse className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-medium">Krankmeldung</h3>
                <p className="text-white/70 text-sm">Melde dich krank und verfolge den Status</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-medium">Gehalt</h3>
                <p className="text-white/70 text-sm">Sieh deine Gehaltsabrechnungen und Boni ein</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 backdrop-blur-sm flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-medium">Neuigkeiten</h3>
                <p className="text-white/70 text-sm">Bleibe über wichtige Updates informiert</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12 bg-background">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center justify-center gap-4 mb-8">
            <img src={flineLogo} alt="Fline Logo" className="w-16 h-16 rounded-full object-cover shadow-lg" />
            <div>
              <h1 className="text-3xl tracking-tight bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                <span className="font-light">FLINE.</span><span className="font-bold">Cloud</span>
              </h1>
            </div>
          </div>
          
          <Card className="border-0 shadow-2xl bg-card/80 backdrop-blur-sm">
            <CardHeader className="space-y-1 pb-6">
              <CardTitle className="text-2xl font-bold text-center">
                Anmeldung
              </CardTitle>
              <CardDescription className="text-center">
                Melde dich mit deinem Konto an
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLocked && (
                <Alert variant="destructive" className="mb-4">
                  <ShieldAlert className="h-4 w-4" />
                  <AlertDescription>
                    Zu viele Fehlversuche. Bitte warte {formatTimeRemaining(lockTimeRemaining)} bevor du es erneut versuchst.
                  </AlertDescription>
                </Alert>
              )}
              
              {!isLocked && attemptsRemaining < MAX_ATTEMPTS && attemptsRemaining > 0 && (
                <Alert variant="destructive" className="mb-4">
                  <ShieldAlert className="h-4 w-4" />
                  <AlertDescription>
                    Falsches Passwort. Noch {attemptsRemaining} Versuch{attemptsRemaining !== 1 ? 'e' : ''} übrig.
                  </AlertDescription>
                </Alert>
              )}
              
              <form onSubmit={handleLogin} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="login-email" className="text-sm font-medium">E-Mail</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input 
                      id="login-email" 
                      type="email" 
                      placeholder="E-Mail eingeben" 
                      value={email} 
                      onChange={e => setEmail(e.target.value)} 
                      required 
                      disabled={isLocked}
                      className="pl-11 h-12 text-base" 
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password" className="text-sm font-medium">Passwort</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input 
                      id="login-password" 
                      type={showPassword ? "text" : "password"} 
                      placeholder="Passwort eingeben" 
                      value={password} 
                      onChange={e => setPassword(e.target.value)} 
                      required 
                      disabled={isLocked}
                      className="pl-11 pr-11 h-12 text-base" 
                    />
                    <button 
                      type="button" 
                      onClick={() => setShowPassword(!showPassword)} 
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      disabled={isLocked}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
                <Button 
                  type="submit" 
                  className="w-full h-12 text-base font-semibold bg-gradient-to-r from-primary to-accent hover:opacity-90 transition-all duration-300 shadow-lg hover:shadow-xl" 
                  disabled={loading || isLocked}
                >
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Anmelden...
                    </div>
                  ) : isLocked ? (
                    `Gesperrt (${formatTimeRemaining(lockTimeRemaining)})`
                  ) : (
                    "Anmelden"
                  )}
                </Button>
              </form>
              
              <p className="text-center text-sm text-muted-foreground mt-6">
                Kein Konto? Wende dich an HR.
              </p>
            </CardContent>
          </Card>
          
          <p className="text-center text-sm text-muted-foreground mt-6">
            &copy; {new Date().getFullYear()} FLINE SH.P.K. Alle Rechte vorbehalten.
          </p>
        </div>
      </div>
    </div>;
}
