import { LucideIcon } from "lucide-react";

interface AgentPageHeaderProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  children?: React.ReactNode;
}

export function AgentPageHeader({ title, subtitle, icon: Icon, children }: AgentPageHeaderProps) {
  return (
    <div className="relative overflow-hidden bg-gradient-to-r from-primary via-[hsl(270,70%,55%)] to-accent p-6 lg:p-8 -mx-4 sm:-mx-6 lg:-mx-8">
      {/* Decorative Elements */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
      <div className="absolute bottom-0 left-1/4 w-24 h-24 bg-white/10 rounded-full blur-xl" />
      <div className="absolute top-1/2 right-1/4 w-16 h-16 bg-white/5 rounded-full blur-lg" />
      
      <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
            <Icon className="h-6 w-6 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-primary-foreground">
              {title}
            </h1>
            <p className="text-primary-foreground/80 text-sm mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>
        
        {children && (
          <div className="flex items-center gap-3">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
