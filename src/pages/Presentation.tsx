import { useEffect, useRef, useState, useCallback } from "react";
import { Clock, Calendar, Shield, Users, TrendingUp, FileText, CheckCircle, Play, Pause, Coffee, Sun, Euro, BarChart3, Bell, ChevronDown, ChevronUp, Star, Briefcase, HeadphonesIcon, ArrowRight, Timer, CalendarCheck, BadgeEuro, Lock, Eye, MessageSquare, Wallet, HeartPulse, Zap, Target, PieChart, Layers, Globe, Database, Award, Rocket, LineChart } from "lucide-react";
import flineLogo from "@/assets/fline-logo-new.png";
const SLIDE_COUNT = 12;
const SLIDE_LABELS = ["Start", "Architektur", "Dashboard", "Neuigkeiten", "Zeiterfassung", "Arbeitszeitverlauf", "Dienstplan", "Feedback", "Urlaub", "Krankmeldung", "Gehalt", "Abschluss"];

// ─── Dot Navigation ─────────────────────────────────────────────
function DotNav({
  active,
  onDot
}: {
  active: number;
  onDot: (i: number) => void;
}) {
  return <nav className="fixed right-6 top-1/2 -translate-y-1/2 z-50 flex flex-col gap-2">
      {SLIDE_LABELS.map((label, i) => <button key={i} onClick={() => onDot(i)} aria-label={`Folie ${i + 1}: ${label}`} title={label} className="group flex items-center gap-2">
          <span className="hidden group-hover:block text-xs text-gray-500 whitespace-nowrap pr-1 animate-fade-in">
            {label}
          </span>
          <span className="block rounded-full border-2 transition-all duration-500" style={{
        width: active === i ? 12 : 8,
        height: active === i ? 12 : 8,
        background: active === i ? "linear-gradient(135deg, #3b82f6, #ec4899)" : "transparent",
        borderColor: active === i ? "#3b82f6" : "#d1d5db",
        boxShadow: active === i ? "0 0 12px rgba(59,130,246,0.5)" : "none"
      }} />
        </button>)}
    </nav>;
}

// ─── Slide-aware animated element ────────────────────────────────
function Morph({
  children,
  className = "",
  delay = 0,
  active = true
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  active?: boolean;
}) {
  return <div className={`transition-all duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${className}`} style={{
    transitionDelay: `${delay}ms`,
    opacity: active ? 1 : 0,
    transform: active ? "translateY(0) scale(1)" : "translateY(60px) scale(0.95)",
    filter: active ? "blur(0px)" : "blur(8px)"
  }}>
      {children}
    </div>;
}

// ─── Light card ──────────────────────────────────────────────────
function LightCard({
  children,
  className = ""
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`bg-white rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.06)] border border-gray-100 ${className}`}>
      {children}
    </div>;
}

// ─── KPI card ───────────────────────────────────────────────────
function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  color = "from-blue-500 to-pink-500",
  delay = 0,
  active = true
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  color?: string;
  delay?: number;
  active?: boolean;
}) {
  return <Morph delay={delay} active={active}>
      <LightCard className="p-5 flex flex-col gap-2 hover:scale-105 hover:shadow-lg transition-all duration-300">
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
        <span className="text-gray-400 text-xs font-medium uppercase tracking-wider">{label}</span>
        <span className="text-gray-900 text-2xl font-bold">{value}</span>
        {sub && <span className="text-gray-400 text-xs">{sub}</span>}
      </LightCard>
    </Morph>;
}

// ─── Feature bullet ──────────────────────────────────────────────
function Feature({
  icon: Icon,
  title,
  desc,
  delay = 0,
  active = true
}: {
  icon: React.ElementType;
  title: string;
  desc: string;
  delay?: number;
  active?: boolean;
}) {
  return <Morph delay={delay} active={active} className="flex gap-4 items-start">
      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-100 to-pink-100 border border-blue-200/50 flex items-center justify-center flex-shrink-0">
        <Icon className="w-6 h-6 text-blue-600" />
      </div>
      <div>
        <h3 className="text-gray-900 font-semibold text-lg">{title}</h3>
        <p className="text-gray-500 text-sm mt-1 leading-relaxed">{desc}</p>
      </div>
    </Morph>;
}

// ─── Role card ───────────────────────────────────────────────────
function RoleCard({
  icon: Icon,
  name,
  desc,
  highlighted = false,
  delay = 0,
  active = true
}: {
  icon: React.ElementType;
  name: string;
  desc: string;
  highlighted?: boolean;
  delay?: number;
  active?: boolean;
}) {
  return <Morph delay={delay} active={active}>
      <div className={`p-6 rounded-2xl border transition-all duration-500 ${highlighted ? "bg-gradient-to-br from-blue-50 to-pink-50 border-blue-300 shadow-[0_8px_32px_rgba(59,130,246,0.15)] scale-105" : "bg-white border-gray-200 hover:shadow-md"}`}>
        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${highlighted ? "bg-gradient-to-br from-blue-500 to-pink-500" : "bg-gray-100"}`}>
          <Icon className={`w-7 h-7 ${highlighted ? "text-white" : "text-gray-500"}`} />
        </div>
        <h3 className={`font-bold text-lg ${highlighted ? "text-gray-900" : "text-gray-700"}`}>{name}</h3>
        <p className={`text-sm mt-2 leading-relaxed ${highlighted ? "text-gray-600" : "text-gray-400"}`}>{desc}</p>
        {highlighted && <span className="inline-block mt-3 px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 border border-blue-200">
            Im Fokus dieser Präsentation
          </span>}
      </div>
    </Morph>;
}

// ─── Slide wrapper with scroll-snap ──────────────────────────────
function Slide({
  children,
  className = ""
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <section className={`h-screen w-full flex items-center justify-center px-6 relative overflow-hidden snap-start snap-always ${className}`}>
      {children}
    </section>;
}

// ─── Investor value badge ────────────────────────────────────────
function InvestorBadge({
  text
}: {
  text: string;
}) {
  return <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
      <TrendingUp className="w-3 h-3" />
      {text}
    </span>;
}

// ─── Animated gradient blob ──────────────────────────────────────
function GradientBlob({
  className = "",
  color = "from-blue-400 to-pink-400",
  active = true
}: {
  className?: string;
  color?: string;
  active?: boolean;
}) {
  return <div className={`absolute rounded-full bg-gradient-to-br ${color} blur-[100px] transition-all duration-[1200ms] ease-out ${className}`} style={{
    opacity: active ? 0.2 : 0,
    transform: active ? "scale(1)" : "scale(0.5)"
  }} />;
}

// ─── 3D Animated Logo ────────────────────────────────────────────
function AnimatedLogo({
  active
}: {
  active: boolean;
}) {
  return <div className="transition-all duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)]" style={{
    perspective: "1200px",
    opacity: active ? 1 : 0,
    transform: active ? "translateY(0)" : "translateY(40px)"
  }}>
      <div className="relative" style={{
      animation: active ? "logoFloat 6s ease-in-out infinite, logoRotate3D 12s ease-in-out infinite" : "none"
    }}>
        <img alt="FLINE.Cloud Logo" className="h-40 md:h-56 lg:h-64 object-contain" style={{
        filter: "drop-shadow(0 20px 40px rgba(59,130,246,0.3)) drop-shadow(0 8px 16px rgba(236,72,153,0.2))",
        mixBlendMode: "multiply",
        background: "transparent"
      }} src="/lovable-uploads/8f8c9b68-a4c8-4632-ac40-6007e3d8ce66.png" />
        {/* Glow ring behind logo */}
        <div className="absolute inset-0 -z-10 rounded-full" style={{
        background: "radial-gradient(ellipse at center, rgba(59,130,246,0.15) 0%, rgba(236,72,153,0.1) 40%, transparent 70%)",
        transform: "scale(1.8)",
        animation: active ? "logoPulse 4s ease-in-out infinite" : "none"
      }} />
      </div>
    </div>;
}

// ─── Small slide logo (for inner slides) ─────────────────────────
function SlideLogo() {
  return (
    <div className="absolute top-6 left-6 z-20 flex items-center gap-2 opacity-60">
      <img
        src="/lovable-uploads/8f8c9b68-a4c8-4632-ac40-6007e3d8ce66.png"
        alt="FLINE.Cloud"
        className="h-8 object-contain"
        style={{ mixBlendMode: "multiply", background: "transparent" }}
      />
    </div>
  );
}

// ─── Slide progress bar ──────────────────────────────────────────
function ProgressBar({
  active
}: {
  active: number;
}) {
  const pct = (active + 1) / SLIDE_COUNT * 100;
  return <div className="fixed top-0 left-0 w-full h-1 z-50">
      <div className="h-full bg-gradient-to-r from-blue-500 via-fuchsia-500 to-pink-500 transition-all duration-700 ease-out" style={{
      width: `${pct}%`
    }} />
    </div>;
}

// ═══════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════
export default function Presentation() {
  const [activeSlide, setActiveSlide] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const observers: IntersectionObserver[] = [];
    slideRefs.current.forEach((el, idx) => {
      if (!el) return;
      const obs = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) setActiveSlide(idx);
      }, {
        threshold: 0.6
      });
      obs.observe(el);
      observers.push(obs);
    });
    return () => observers.forEach(o => o.disconnect());
  }, []);
  const scrollTo = useCallback((idx: number) => {
    slideRefs.current[idx]?.scrollIntoView({
      behavior: "smooth"
    });
  }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        scrollTo(Math.min(activeSlide + 1, SLIDE_COUNT - 1));
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        scrollTo(Math.max(activeSlide - 1, 0));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [activeSlide, scrollTo]);
  const setRef = (idx: number) => (el: HTMLElement | null) => {
    slideRefs.current[idx] = el;
  };
  const isActive = (idx: number) => activeSlide === idx;
  return <div ref={containerRef} className="bg-gray-50 text-gray-900 h-screen overflow-y-auto scroll-smooth snap-y snap-mandatory">

      {/* Global CSS for logo animations */}
      <style>{`
        @keyframes logoFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-16px); }
        }
        @keyframes logoRotate3D {
          0%, 100% { transform: rotateY(0deg) rotateX(0deg); }
          25% { transform: rotateY(8deg) rotateX(2deg); }
          50% { transform: rotateY(0deg) rotateX(-2deg); }
          75% { transform: rotateY(-8deg) rotateX(1deg); }
        }
        @keyframes logoPulse {
          0%, 100% { opacity: 0.4; transform: scale(1.8); }
          50% { opacity: 0.7; transform: scale(2.1); }
        }
      `}</style>

      <ProgressBar active={activeSlide} />
      <DotNav active={activeSlide} onDot={scrollTo} />
      

      {/* ═══ SLIDE 1: Deckblatt ═══ */}
      <section ref={setRef(0)}>
        <Slide className="bg-white">
          <GradientBlob className="w-[700px] h-[700px] -top-60 -right-40" color="from-blue-400 to-blue-500" active={isActive(0)} />
          <GradientBlob className="w-[600px] h-[600px] -bottom-40 -left-40" color="from-pink-400 to-rose-400" active={isActive(0)} />
          <GradientBlob className="w-[400px] h-[400px] top-1/3 left-1/4" color="from-blue-300 to-indigo-400" active={isActive(0)} />
          <GradientBlob className="w-[300px] h-[300px] bottom-1/4 right-1/4" color="from-fuchsia-400 to-pink-400" active={isActive(0)} />

          <div className="relative z-10 text-center flex flex-col items-center">
            <AnimatedLogo active={isActive(0)} />
            <Morph delay={400} active={isActive(0)}>
              <h1 className="text-6xl md:text-8xl lg:text-9xl font-black tracking-tight leading-none mt-8">
                <span className="bg-gradient-to-r from-blue-600 via-fuchsia-500 to-pink-500 bg-clip-text text-transparent">
                  FLINE goes Cloud!
                </span>
              </h1>
            </Morph>
            <Morph delay={600} active={isActive(0)}>
              <h2 className="text-2xl md:text-4xl font-bold mt-6 text-gray-600">
                A People's Company for the People!
              </h2>
            </Morph>
            <Morph delay={900} active={isActive(0)}>
              <button onClick={() => scrollTo(1)} className="mt-16 text-gray-400 hover:text-blue-500 transition-colors">
                <ChevronDown className="w-8 h-8 animate-bounce" />
              </button>
            </Morph>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 2: Rollenkonzept & Sicherheitsarchitektur ═══ */}
      <section ref={setRef(1)}>
        <Slide className="bg-gray-50">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] top-10 -right-20" color="from-blue-400 to-indigo-400" active={isActive(1)} />
          <GradientBlob className="w-[300px] h-[300px] bottom-20 left-10" color="from-pink-300 to-rose-400" active={isActive(1)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <Morph active={isActive(1)}>
              <span className="text-blue-600 text-sm font-semibold uppercase tracking-widest">Sicherheitsarchitektur</span>
              <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-4 text-gray-900">Vier Rollen, ein System</h2>
              <p className="text-gray-500 max-w-3xl mb-4 leading-relaxed">
                Granulares Berechtigungssystem mit Row Level Security auf Datenbankebene. Jede Rolle hat exakt die Sichtbarkeit, die sie braucht -- Zero-Trust-Ansatz ab der ersten Zeile Code.
              </p>
              <InvestorBadge text="Row Level Security -- Supabase" />
            </Morph>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mt-10">
              <RoleCard icon={Briefcase} name="HR" desc="Globale Verwaltung: Nutzeranlage, Urlaubskontingente, Projekteinstellungen und vollständige Datenhoheit." delay={200} active={isActive(1)} />
              <RoleCard icon={BarChart3} name="WMF" desc="Workforce Management: Schichtplanung, Zeitüberwachung, Auslastungsanalyse über alle Projekte hinweg." delay={350} active={isActive(1)} />
              <RoleCard icon={Users} name="Teamleiter" desc="Operative Führung: Dienstpläne, Sales-Erfassung, Feedback und Live-Monitoring des eigenen Teams." delay={500} active={isActive(1)} />
              <RoleCard icon={HeadphonesIcon} name="Agent" desc="Intuitiver Self-Service: Stempeln, Dienstplan, Urlaub, Gehalt -- maximale Autonomie, minimaler Schulungsaufwand." highlighted delay={650} active={isActive(1)} />
            </div>

            <Morph delay={800} active={isActive(1)}>
              <div className="mt-10 flex items-center gap-3 text-gray-400 text-sm">
                <Lock className="w-4 h-4" />
                <span>Die folgenden Folien zeigen den Agent-Bereich im Detail -- das Herzstück der Benutzerakzeptanz.</span>
              </div>
            </Morph>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 3: Dashboard ═══ */}
      <section ref={setRef(2)}>
        <Slide className="bg-white">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] bottom-0 -left-20" color="from-blue-400 to-blue-500" active={isActive(2)} />
          <GradientBlob className="w-[400px] h-[400px] top-10 right-10" color="from-pink-300 to-rose-400" active={isActive(2)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <Morph active={isActive(2)}>
              <span className="text-pink-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Dashboard</span>
              <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-4">Personalisierte Übersicht</h2>
              <p className="text-gray-500 max-w-2xl mb-4">
                Das Dashboard aggregiert alle relevanten KPIs des Agenten in Echtzeit. Reduziert Rückfragen an Teamleiter um bis zu 80%.
              </p>
              <InvestorBadge text="Self-Service reduziert Support-Kosten" />
            </Morph>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
              <KpiCard icon={Clock} label="Plus/Minus" value="+2,5 Std" sub="Echtzeit-Berechnung" color="from-blue-500 to-blue-400" delay={200} active={isActive(2)} />
              <KpiCard icon={Calendar} label="Urlaubstage" value="18" sub="Automatisch berechnet" color="from-blue-400 to-indigo-400" delay={350} active={isActive(2)} />
              <KpiCard icon={FileText} label="Offene Anträge" value="2" sub="Live-Status" color="from-pink-500 to-rose-400" delay={500} active={isActive(2)} />
              <KpiCard icon={Euro} label="Bonus" value="340 EUR" sub="Aktueller Monat" color="from-fuchsia-500 to-pink-400" delay={650} active={isActive(2)} />
            </div>

            <Morph delay={700} active={isActive(2)}>
              <LightCard className="mt-8 p-6">
                <h3 className="text-gray-400 text-sm font-medium mb-4 uppercase tracking-wider">Wochenübersicht -- Arbeitsstunden</h3>
                <div className="grid grid-cols-7 gap-2">
                  {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d, i) => <div key={d} className="text-center">
                      <span className="text-gray-400 text-xs">{d}</span>
                      <div className={`mt-2 h-20 rounded-lg flex items-end justify-center pb-2 ${i < 5 ? "bg-gradient-to-t from-blue-100 to-transparent border border-blue-200/50" : "bg-gray-50 border border-gray-100"}`}>
                        {i < 5 && <span className="text-gray-600 text-xs font-medium">{["7,5", "8,0", "7,5", "8,0", "6,5"][i]} Std</span>}
                        {i >= 5 && <span className="text-gray-300 text-xs">Frei</span>}
                      </div>
                    </div>)}
                </div>
              </LightCard>
            </Morph>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 4: Neuigkeiten ═══ */}
      <section ref={setRef(3)}>
        <Slide className="bg-gray-50">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] top-10 right-10" color="from-pink-400 to-rose-400" active={isActive(3)} />
          <GradientBlob className="w-[300px] h-[300px] bottom-20 left-20" color="from-blue-300 to-blue-400" active={isActive(3)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div>
                <Morph active={isActive(3)}>
                  <span className="text-pink-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Neuigkeiten</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Interne Kommunikation</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Zentraler Nachrichtenkanal, der sicherstellt, dass operative Informationen jeden Agenten erreichen -- ohne E-Mail-Chaos.
                  </p>
                  <InvestorBadge text="100% Informationsreichweite" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={Bell} title="Push-Benachrichtigungen" desc="Echtzeit-Benachrichtigungen bei neuen Nachrichten, Planänderungen oder genehmigten Anträgen." delay={200} active={isActive(3)} />
                  <Feature icon={Eye} title="Lesebestätigung" desc="Ungelesene Nachrichten werden visuell hervorgehoben -- kein Update geht verloren." delay={350} active={isActive(3)} />
                  <Feature icon={Layers} title="Kategorisiert" desc="Nachrichten werden nach Typ gruppiert: Dienstplan, Urlaub, allgemeine Informationen." delay={500} active={isActive(3)} />
                </div>
              </div>
              <Morph delay={300} active={isActive(3)}>
                <LightCard className="p-6">
                  <h3 className="text-gray-400 text-sm font-medium mb-5 uppercase tracking-wider">Neuigkeiten</h3>
                  <div className="space-y-3">
                    {[{
                    title: "Dienstplan KW 07 veröffentlicht",
                    time: "Vor 2 Stunden",
                    type: "Dienstplan",
                    unread: true
                  }, {
                    title: "Urlaub 24.02.--28.02. genehmigt",
                    time: "Vor 5 Stunden",
                    type: "Urlaub",
                    unread: true
                  }, {
                    title: "Neues Bonus-Modell ab März",
                    time: "Gestern",
                    type: "Info",
                    unread: false
                  }, {
                    title: "Systemwartung am Sonntag",
                    time: "Vor 2 Tagen",
                    type: "System",
                    unread: false
                  }].map((n, i) => <div key={i} className={`flex items-start gap-3 p-4 rounded-xl border transition-all duration-500 ${n.unread ? "bg-blue-50 border-blue-200" : "bg-gray-50 border-gray-100"}`} style={{
                    transitionDelay: `${400 + i * 100}ms`
                  }}>
                        {n.unread && <span className="w-2 h-2 rounded-full bg-blue-500 mt-2 flex-shrink-0" />}
                        {!n.unread && <span className="w-2 h-2 rounded-full bg-gray-300 mt-2 flex-shrink-0" />}
                        <div className="flex-1">
                          <span className={`text-sm font-medium ${n.unread ? "text-gray-900" : "text-gray-500"}`}>{n.title}</span>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-gray-400 text-xs">{n.time}</span>
                            <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{n.type}</span>
                          </div>
                        </div>
                      </div>)}
                  </div>
                </LightCard>
              </Morph>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 5: Zeiterfassung ═══ */}
      <section ref={setRef(4)}>
        <Slide className="bg-white">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] top-20 -left-20" color="from-blue-300 to-indigo-400" active={isActive(4)} />
          <GradientBlob className="w-[400px] h-[400px] bottom-10 right-0" color="from-pink-400 to-rose-400" active={isActive(4)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div>
                <Morph active={isActive(4)}>
                  <span className="text-blue-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Zeiterfassung</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Ein Klick, volle Kontrolle</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Die One-Click-Zeiterfassung eliminiert manuelle Fehler und liefert sekundengenaue Daten für Lohnabrechnung und Compliance.
                  </p>
                  <InvestorBadge text="Fehlerquote nahe 0% durch Automatisierung" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={Play} title="Ein-Klick Stempeln" desc="Arbeitsbeginn und -ende ohne Umwege -- mobile-first und barrierefrei." delay={200} active={isActive(4)} />
                  <Feature icon={Coffee} title="Differenzierte Pausen" desc="Kleine und große Pausen getrennt erfasst, automatisch in Netto-Stunden verrechnet." delay={350} active={isActive(4)} />
                  <Feature icon={Timer} title="Live-Anzeige" desc="Echtzeit-Timer zeigt aktuelle Arbeitszeit, Pausenstatus und Soll/Ist-Vergleich." delay={500} active={isActive(4)} />
                  <Feature icon={Database} title="Revisionssicher" desc="Jede Buchung wird mit Zeitstempel und Audit-Trail protokolliert." delay={650} active={isActive(4)} />
                </div>
              </div>
              <Morph delay={400} active={isActive(4)}>
                <LightCard className="p-8">
                  <div className="text-center mb-8">
                    <span className="text-gray-400 text-sm">Aktuelle Sitzung</span>
                    <div className="text-5xl font-bold text-gray-900 mt-2 font-mono tracking-wider">04:32:15</div>
                    <span className="text-emerald-600 text-sm mt-2 inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Aktiv
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 mb-6">
                    <div className="bg-gray-50 rounded-xl p-3 text-center">
                      <span className="text-gray-400 text-xs">Beginn</span>
                      <p className="text-gray-900 font-semibold mt-1">08:00</p>
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3 text-center">
                      <span className="text-gray-400 text-xs">Pause</span>
                      <p className="text-gray-900 font-semibold mt-1">30 Min</p>
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3 text-center">
                      <span className="text-gray-400 text-xs">Netto</span>
                      <p className="text-gray-900 font-semibold mt-1">4,0 Std</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <button className="flex-1 py-3 rounded-xl bg-gradient-to-r from-blue-400 to-blue-500 text-white font-semibold flex items-center justify-center gap-2 cursor-default">
                      <Pause className="w-4 h-4" /> Pause
                    </button>
                    <button className="flex-1 py-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-semibold flex items-center justify-center gap-2 cursor-default">
                      <Clock className="w-4 h-4" /> Feierabend
                    </button>
                  </div>
                </LightCard>
              </Morph>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 6: Arbeitszeit-Uebersicht ═══ */}
      <section ref={setRef(5)}>
        <Slide className="bg-gray-50">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] bottom-10 left-20" color="from-blue-400 to-blue-300" active={isActive(5)} />
          <GradientBlob className="w-[300px] h-[300px] top-20 right-10" color="from-fuchsia-300 to-pink-400" active={isActive(5)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <Morph delay={200} active={isActive(5)}>
                <LightCard className="p-6">
                  <h3 className="text-gray-400 text-sm font-medium mb-5 uppercase tracking-wider">Arbeitszeitverlauf -- Februar 2026</h3>
                  <div className="space-y-2">
                    {[{
                    date: "Mo, 03.02.",
                    planned: "8,0",
                    actual: "8,2",
                    delta: "+0,2",
                    positive: true
                  }, {
                    date: "Di, 04.02.",
                    planned: "8,0",
                    actual: "7,5",
                    delta: "-0,5",
                    positive: false
                  }, {
                    date: "Mi, 05.02.",
                    planned: "8,0",
                    actual: "8,0",
                    delta: "0,0",
                    positive: true
                  }, {
                    date: "Do, 06.02.",
                    planned: "8,0",
                    actual: "8,5",
                    delta: "+0,5",
                    positive: true
                  }, {
                    date: "Fr, 07.02.",
                    planned: "6,0",
                    actual: "6,2",
                    delta: "+0,2",
                    positive: true
                  }].map((d, i) => <div key={i} className="grid grid-cols-4 gap-2 p-3 rounded-xl bg-gray-50 border border-gray-100 text-sm">
                        <span className="text-gray-600">{d.date}</span>
                        <span className="text-gray-400 text-center">Soll: {d.planned}</span>
                        <span className="text-gray-900 text-center font-medium">Ist: {d.actual}</span>
                        <span className={`text-right font-semibold ${d.positive ? "text-emerald-600" : "text-rose-500"}`}>
                          {d.delta} Std
                        </span>
                      </div>)}
                  </div>
                  <div className="mt-4 p-4 rounded-xl bg-gradient-to-r from-blue-50 to-pink-50 border border-blue-200/50">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500 text-sm">Monatssaldo</span>
                      <span className="text-emerald-600 text-xl font-bold">+2,5 Std</span>
                    </div>
                  </div>
                </LightCard>
              </Morph>
              <div>
                <Morph active={isActive(5)}>
                  <span className="text-blue-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Arbeitszeit-Übersicht</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Transparenter Soll/Ist-Vergleich</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Jeder Agent sieht seinen vollständigen Arbeitszeitverlauf mit tagesgenauen Soll/Ist-Abweichungen. Das schafft Vertrauen und reduziert Gehaltsreklamationen.
                  </p>
                  <InvestorBadge text="Reduktion Gehaltsreklamationen um 90%" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={LineChart} title="Tagesgenaue Analyse" desc="Soll- und Ist-Stunden pro Arbeitstag mit automatischer Delta-Berechnung." delay={200} active={isActive(5)} />
                  <Feature icon={TrendingUp} title="Monatssaldo" desc="Kumulierter Überblick über Plus- und Minusstunden des gesamten Monats." delay={350} active={isActive(5)} />
                  <Feature icon={Target} title="Vertragsstunden" desc="Abgleich mit den vertraglich vereinbarten Monatsstunden in Echtzeit." delay={500} active={isActive(5)} />
                </div>
              </div>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 7: Mein Dienstplan ═══ */}
      <section ref={setRef(6)}>
        <Slide className="bg-white">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] bottom-10 -right-20" color="from-blue-400 to-indigo-400" active={isActive(6)} />
          <GradientBlob className="w-[400px] h-[400px] top-10 left-0" color="from-pink-300 to-rose-300" active={isActive(6)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <Morph delay={200} active={isActive(6)}>
                <LightCard className="p-6">
                  <h3 className="text-gray-400 text-sm font-medium mb-5 uppercase tracking-wider">Mein Dienstplan -- KW 06</h3>
                  <div className="space-y-2">
                    {[{
                    day: "Montag",
                    shift: "08:00 - 16:30",
                    type: "Frühschicht",
                    color: "from-blue-50 to-blue-100",
                    border: "border-blue-200"
                  }, {
                    day: "Dienstag",
                    shift: "08:00 - 16:30",
                    type: "Frühschicht",
                    color: "from-blue-50 to-blue-100",
                    border: "border-blue-200"
                  }, {
                    day: "Mittwoch",
                    shift: "12:00 - 20:30",
                    type: "Spätschicht",
                    color: "from-pink-50 to-pink-100",
                    border: "border-pink-200"
                  }, {
                    day: "Donnerstag",
                    shift: "08:00 - 16:30",
                    type: "Frühschicht",
                    color: "from-blue-50 to-blue-100",
                    border: "border-blue-200"
                  }, {
                    day: "Freitag",
                    shift: "08:00 - 14:00",
                    type: "Kurzschicht",
                    color: "from-blue-50 to-indigo-100",
                    border: "border-indigo-200"
                  }, {
                    day: "Samstag",
                    shift: "Frei",
                    type: "",
                    color: "from-gray-50 to-gray-50",
                    border: "border-gray-100"
                  }, {
                    day: "Sonntag",
                    shift: "Frei",
                    type: "",
                    color: "from-gray-50 to-gray-50",
                    border: "border-gray-100"
                  }].map(d => <div key={d.day} className={`flex items-center justify-between p-3 rounded-xl bg-gradient-to-r ${d.color} border ${d.border}`}>
                        <div className="flex items-center gap-3">
                          <span className="text-gray-600 text-sm w-24">{d.day}</span>
                          <span className="text-gray-900 font-medium text-sm">{d.shift}</span>
                        </div>
                        {d.type && <span className="text-gray-500 text-xs px-2 py-1 rounded-full bg-white/70">{d.type}</span>}
                      </div>)}
                  </div>
                </LightCard>
              </Morph>
              <div>
                <Morph active={isActive(6)}>
                  <span className="text-blue-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Mein Dienstplan</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Schichtplan immer verfügbar</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Jeder Agent sieht seinen persönlichen Wochenplan in Echtzeit. Änderungen werden sofort synchronisiert -- keine veralteten Ausdrucke mehr.
                  </p>
                  <InvestorBadge text="Eliminiert Planungsfehler" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={CalendarCheck} title="Persönlicher Wochenplan" desc="Farbcodierte Schichten mit Start- und Endzeiten auf einen Blick." delay={200} active={isActive(6)} />
                  <Feature icon={Sun} title="Schichttyp-Erkennung" desc="Früh-, Spät- und Kurzschichten visuell differenziert." delay={350} active={isActive(6)} />
                  <Feature icon={Bell} title="Änderungsbenachrichtigung" desc="Push-Notification bei jeder Planänderung -- kein Update wird verpasst." delay={500} active={isActive(6)} />
                </div>
              </div>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 8: Mein Feedback ═══ */}
      <section ref={setRef(7)}>
        <Slide className="bg-gray-50">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] top-20 -left-20" color="from-pink-300 to-fuchsia-400" active={isActive(7)} />
          <GradientBlob className="w-[300px] h-[300px] bottom-10 right-20" color="from-blue-400 to-blue-500" active={isActive(7)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div>
                <Morph active={isActive(7)}>
                  <span className="text-pink-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Mein Feedback</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Leistung sichtbar machen</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Strukturiertes Feedback-System mit gewichteten Kategorien. Agenten erhalten transparente Leistungsbewertungen -- fördert Entwicklung und Retention.
                  </p>
                  <InvestorBadge text="Stärkt Mitarbeiterbindung" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={Star} title="Gewichtete Kategorien" desc="Bewertung nach individuellen Kategorien wie Gesprächsführung, Produktwissen, Abschlussrate." delay={200} active={isActive(7)} />
                  <Feature icon={Award} title="Scoring-System" desc="Gesamtscore aus gewichteten Einzelkategorien -- transparent und nachvollziehbar." delay={350} active={isActive(7)} />
                  <Feature icon={MessageSquare} title="Qualitatives Feedback" desc="Stärken, Verbesserungsfelder und nächste Schritte als Freitext vom Teamleiter." delay={500} active={isActive(7)} />
                  <Feature icon={LineChart} title="Entwicklungsverlauf" desc="Historische Feedbacks zeigen den Fortschritt über die Zeit." delay={650} active={isActive(7)} />
                </div>
              </div>
              <Morph delay={300} active={isActive(7)}>
                <LightCard className="p-6">
                  <h3 className="text-gray-400 text-sm font-medium mb-5 uppercase tracking-wider">Letztes Feedback -- 01.02.2026</h3>
                  <div className="space-y-3 mb-4">
                    {[{
                    cat: "Gesprächsführung",
                    score: 9,
                    max: 10,
                    pct: 90
                  }, {
                    cat: "Produktwissen",
                    score: 8,
                    max: 10,
                    pct: 80
                  }, {
                    cat: "Abschlussrate",
                    score: 7,
                    max: 10,
                    pct: 70
                  }, {
                    cat: "Kundenzufriedenheit",
                    score: 9,
                    max: 10,
                    pct: 90
                  }].map(f => <div key={f.cat} className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                        <div className="flex justify-between text-sm mb-2">
                          <span className="text-gray-600">{f.cat}</span>
                          <span className="text-gray-900 font-semibold">{f.score}/{f.max}</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
                          <div className="h-1.5 rounded-full bg-gradient-to-r from-blue-400 to-pink-400 transition-all duration-1000 ease-out" style={{
                        width: isActive(7) ? `${f.pct}%` : "0%"
                      }} />
                        </div>
                      </div>)}
                  </div>
                  <div className="p-4 rounded-xl bg-gradient-to-r from-blue-50 to-pink-50 border border-blue-200/50">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500 text-sm">Gesamtscore</span>
                      <span className="text-blue-600 text-2xl font-bold">8,3 / 10</span>
                    </div>
                  </div>
                  <div className="mt-4 p-3 rounded-xl bg-gray-50 border border-gray-100">
                    <span className="text-gray-400 text-xs uppercase tracking-wider">Stärken</span>
                    <p className="text-gray-600 text-sm mt-1">Sehr gute Kundenansprache, hohe Empathie im Gespräch.</p>
                  </div>
                </LightCard>
              </Morph>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 9: Urlaub beantragen ═══ */}
      <section ref={setRef(8)}>
        <Slide className="bg-white">
          <SlideLogo />
          <GradientBlob className="w-[400px] h-[400px] top-40 left-1/2" color="from-blue-300 to-blue-400" active={isActive(8)} />
          <GradientBlob className="w-[300px] h-[300px] bottom-10 -left-10" color="from-pink-300 to-fuchsia-400" active={isActive(8)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div>
                <Morph active={isActive(8)}>
                  <span className="text-blue-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Urlaub beantragen</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Digitale Urlaubsverwaltung</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Volldigitaler Urlaubsprozess von der Beantragung bis zur Genehmigung. Automatische Resturlaubsberechnung eliminiert manuelle Prozesse komplett.
                  </p>
                  <InvestorBadge text="Null Papierprozesse" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={Calendar} title="Kalenderauswahl" desc="Intuitive Datumsauswahl mit visueller Anzeige bereits gebuchter Tage." delay={200} active={isActive(8)} />
                  <Feature icon={CheckCircle} title="Status-Tracking" desc="Genehmigt, ausstehend oder abgelehnt -- jeder Antrag ist transparent nachverfolgbar." delay={350} active={isActive(8)} />
                  <Feature icon={Eye} title="Resturlaub" desc="Automatisch berechnete verbleibende Urlaubstage inklusive anteiliger Ansprüche." delay={500} active={isActive(8)} />
                  <Feature icon={Zap} title="Sofortige Verarbeitung" desc="Teamleiter und WMF erhalten den Antrag in Echtzeit zur Genehmigung." delay={650} active={isActive(8)} />
                </div>
              </div>
              <Morph delay={300} active={isActive(8)}>
                <LightCard className="p-6">
                  <h3 className="text-gray-400 text-sm font-medium mb-5 uppercase tracking-wider">Meine Urlaubsanträge</h3>
                  <div className="space-y-3">
                    {[{
                    date: "24.02. -- 28.02.2026",
                    days: "5 Tage",
                    status: "Genehmigt",
                    statusColor: "text-emerald-700 bg-emerald-50 border-emerald-200"
                  }, {
                    date: "14.03. -- 14.03.2026",
                    days: "1 Tag",
                    status: "Ausstehend",
                    statusColor: "text-amber-700 bg-amber-50 border-amber-200"
                  }, {
                    date: "07.04. -- 11.04.2026",
                    days: "5 Tage",
                    status: "Ausstehend",
                    statusColor: "text-amber-700 bg-amber-50 border-amber-200"
                  }].map((a, i) => <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-gray-50 border border-gray-100">
                        <div>
                          <span className="text-gray-900 font-medium text-sm">{a.date}</span>
                          <p className="text-gray-400 text-xs mt-1">{a.days}</p>
                        </div>
                        <span className={`text-xs px-3 py-1 rounded-full border ${a.statusColor}`}>{a.status}</span>
                      </div>)}
                  </div>
                  <div className="mt-5 p-4 rounded-xl bg-gradient-to-r from-blue-50 to-pink-50 border border-blue-200/50">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 text-sm">Verbleibende Urlaubstage</span>
                      <span className="text-blue-600 text-2xl font-bold">18</span>
                    </div>
                    <div className="mt-2 w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                      <div className="h-2 rounded-full bg-gradient-to-r from-blue-500 to-pink-400 transition-all duration-1000 ease-out" style={{
                      width: isActive(8) ? "60%" : "0%"
                    }} />
                    </div>
                  </div>
                </LightCard>
              </Morph>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 10: Krankmeldung ═══ */}
      <section ref={setRef(9)}>
        <Slide className="bg-gray-50">
          <SlideLogo />
          <GradientBlob className="w-[400px] h-[400px] bottom-20 right-20" color="from-pink-400 to-rose-300" active={isActive(9)} />
          <GradientBlob className="w-[300px] h-[300px] top-10 left-10" color="from-blue-300 to-blue-400" active={isActive(9)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <Morph delay={200} active={isActive(9)}>
                <LightCard className="p-6">
                  <h3 className="text-gray-400 text-sm font-medium mb-5 uppercase tracking-wider">Krankmeldung einreichen</h3>
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
                      <span className="text-gray-400 text-xs uppercase tracking-wider">Datum</span>
                      <p className="text-gray-900 font-medium mt-1">07. Februar 2026</p>
                    </div>
                    <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
                      <span className="text-gray-400 text-xs uppercase tracking-wider">Grund (optional)</span>
                      <p className="text-gray-500 text-sm mt-1">Erkältung</p>
                    </div>
                    <button className="w-full py-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 text-white font-semibold flex items-center justify-center gap-2 cursor-default">
                      <HeartPulse className="w-4 h-4" /> Krankmeldung senden
                    </button>
                  </div>
                  <div className="mt-5 space-y-2">
                    <h4 className="text-gray-400 text-xs uppercase tracking-wider">Bisherige Kranktage 2026</h4>
                    {[{
                    date: "03.02.2026",
                    status: "Bestätigt"
                  }, {
                    date: "15.01.2026",
                    status: "Bestätigt"
                  }].map((s, i) => <div key={i} className="flex justify-between p-3 rounded-lg bg-gray-50 border border-gray-100 text-sm">
                        <span className="text-gray-600">{s.date}</span>
                        <span className="text-blue-600 text-xs">{s.status}</span>
                      </div>)}
                  </div>
                </LightCard>
              </Morph>
              <div>
                <Morph active={isActive(9)}>
                  <span className="text-pink-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Krankmeldung</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Digitale Krankmeldung</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Ein-Klick-Krankmeldung ersetzt Anrufe und E-Mails. Teamleiter und WMF werden sofort informiert, Schichtplanung wird automatisch angepasst.
                  </p>
                  <InvestorBadge text="Sofortige Kapazitätsanpassung" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={HeartPulse} title="Schnellmeldung" desc="Krankmeldung in unter 10 Sekunden -- direkt aus dem Agent-Portal." delay={200} active={isActive(9)} />
                  <Feature icon={Bell} title="Automatische Benachrichtigung" desc="Teamleiter und WMF erhalten Push-Notification und können Ersatz planen." delay={350} active={isActive(9)} />
                  <Feature icon={PieChart} title="Statistik" desc="Übersicht aller Kranktage des Jahres für den Agenten und das Management." delay={500} active={isActive(9)} />
                </div>
              </div>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 11: Gehalt ═══ */}
      <section ref={setRef(10)}>
        <Slide className="bg-white">
          <SlideLogo />
          <GradientBlob className="w-[500px] h-[500px] bottom-20 right-20" color="from-fuchsia-400 to-pink-400" active={isActive(10)} />
          <GradientBlob className="w-[400px] h-[400px] top-10 -left-10" color="from-blue-400 to-indigo-400" active={isActive(10)} />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <Morph delay={200} active={isActive(10)}>
                <LightCard className="p-6">
                  <h3 className="text-gray-400 text-sm font-medium mb-5 uppercase tracking-wider">Gehaltsübersicht -- Februar 2026</h3>
                  <div className="space-y-3">
                    <div className="flex justify-between p-3 rounded-lg bg-gray-50">
                      <span className="text-gray-500">Grundgehalt</span>
                      <span className="text-gray-900 font-semibold">2.200,00 EUR</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-gray-50">
                      <span className="text-gray-500">Bonus Freenet</span>
                      <span className="text-emerald-600 font-semibold">+180,00 EUR</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-gray-50">
                      <span className="text-gray-500">Bonus Klarmobil</span>
                      <span className="text-emerald-600 font-semibold">+160,00 EUR</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-lg bg-gray-50">
                      <span className="text-gray-500">Ranking-Bonus</span>
                      <span className="text-pink-600 font-semibold">+50,00 EUR</span>
                    </div>
                    <div className="border-t border-gray-200 my-2" />
                    <div className="flex justify-between p-3 rounded-lg bg-gradient-to-r from-blue-50 to-pink-50 border border-blue-200/50">
                      <span className="text-gray-900 font-semibold">Brutto gesamt</span>
                      <span className="text-gray-900 text-xl font-bold">2.590,00 EUR</span>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <div className="text-center p-3 rounded-lg bg-gray-50">
                      <span className="text-gray-400 text-xs">Sales</span>
                      <p className="text-gray-900 font-bold mt-1">47</p>
                    </div>
                    <div className="text-center p-3 rounded-lg bg-gray-50">
                      <span className="text-gray-400 text-xs">Quote</span>
                      <p className="text-emerald-600 font-bold mt-1">38,2%</p>
                    </div>
                    <div className="text-center p-3 rounded-lg bg-gray-50">
                      <span className="text-gray-400 text-xs">Ranking</span>
                      <p className="text-pink-600 font-bold mt-1">#3</p>
                    </div>
                  </div>
                </LightCard>
              </Morph>
              <div>
                <Morph active={isActive(10)}>
                  <span className="text-pink-600 text-sm font-semibold uppercase tracking-widest">Agent-Modul: Gehalt</span>
                  <h2 className="text-4xl md:text-5xl font-bold mt-3 mb-6">Transparente Vergütung</h2>
                  <p className="text-gray-500 mb-4 leading-relaxed">
                    Vollständige Gehaltstransparenz mit aufgeschlüsselten Boni, Sales-Performance und Ranking-Position. Nachvollziehbarkeit steigert die Leistungsmotivation.
                  </p>
                  <InvestorBadge text="Performance-basierte Vergütung" />
                </Morph>
                <div className="space-y-5 mt-8">
                  <Feature icon={BadgeEuro} title="Detaillierte Abrechnung" desc="Grundgehalt, projektspezifische Boni und Abzüge transparent aufgeschlüsselt." delay={200} active={isActive(10)} />
                  <Feature icon={TrendingUp} title="Sales-Performance" desc="Verkaufszahlen, Conversion Rates und Netto-Quoten im Überblick." delay={350} active={isActive(10)} />
                  <Feature icon={Star} title="Ranking & Gamification" desc="Top-Performer erhalten Ranking-Boni -- fördert gesunden Wettbewerb im Team." delay={500} active={isActive(10)} />
                  <Feature icon={FileText} title="PDF-Export" desc="Gehaltsnachweis als PDF-Download für den Agenten jederzeit verfügbar." delay={650} active={isActive(10)} />
                </div>
              </div>
            </div>
          </div>
        </Slide>
      </section>

      {/* ═══ SLIDE 12: Abschluss ═══ */}
      <section ref={setRef(11)}>
        <Slide className="bg-white">
          <GradientBlob className="w-[800px] h-[800px] -bottom-60 left-1/2 -translate-x-1/2" color="from-blue-400 to-blue-500" active={isActive(11)} />
          <GradientBlob className="w-[500px] h-[500px] top-10 -right-20" color="from-fuchsia-400 to-pink-400" active={isActive(11)} />
          <GradientBlob className="w-[400px] h-[400px] top-20 -left-20" color="from-blue-300 to-indigo-400" active={isActive(11)} />
          <GradientBlob className="w-[300px] h-[300px] bottom-20 left-20" color="from-pink-300 to-rose-400" active={isActive(11)} />

          <div className="relative z-10 text-center flex flex-col items-center">
            <AnimatedLogo active={isActive(11)} />
            <Morph delay={400} active={isActive(11)}>
              <h1 className="text-6xl md:text-8xl lg:text-9xl font-black tracking-tight leading-none mt-8">
                <span className="bg-gradient-to-r from-blue-600 via-fuchsia-500 to-pink-500 bg-clip-text text-transparent">
                  FLINE goes Cloud!
                </span>
              </h1>
            </Morph>
            <Morph delay={600} active={isActive(11)}>
              <h2 className="text-2xl md:text-4xl font-bold mt-6 text-gray-600">
                A People's Company for the People!
              </h2>
            </Morph>
            <Morph delay={900} active={isActive(11)}>
              <button onClick={() => scrollTo(0)} className="mt-16 text-gray-400 hover:text-blue-500 transition-colors inline-flex items-center gap-2">
                <ChevronUp className="w-6 h-6" />
                <span className="text-sm">Zurück zum Anfang</span>
              </button>
            </Morph>
          </div>
        </Slide>
      </section>
    </div>;
}