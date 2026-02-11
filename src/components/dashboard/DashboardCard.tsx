import { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface DashboardCardProps {
  title: string;
  value: string | number;
  description?: string;
  icon?: ReactNode;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  className?: string;
  variant?: "default" | "success" | "warning" | "gradient";
}

export function DashboardCard({
  title,
  value,
  description,
  icon,
  trend,
  className,
  variant = "default"
}: DashboardCardProps) {
  const getVariantClasses = () => {
    switch (variant) {
      case "success":
        return "border-success/20 bg-success/5";
      case "warning":
        return "border-warning/20 bg-warning/5";
      case "gradient":
        return "bg-gradient-primary border-0 text-white";
      default:
        return "border-border bg-card";
    }
  };

  const getValueColor = () => {
    // Check if value is NCR percentage or title contains "NCR" or project names
    if ((typeof value === 'string' && value.includes('%')) && 
        (title.includes('NCR') || title.includes('Freenet') || title.includes('Klarmobil'))) {
      const numericValue = parseFloat(value);
      if (numericValue > 35) return "text-green-600 dark:text-green-400";
      if (numericValue < 30) return "text-red-600 dark:text-red-400";
      return "text-orange-500 dark:text-orange-400";
    }
    
    return variant === "gradient" ? "text-white" : "text-foreground";
  };

  return (
    <Card className={cn(
      "transition-all duration-300 hover:shadow-lg hover:scale-[1.02]",
      getVariantClasses(),
      className
    )}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className={cn(
          "text-sm font-medium",
          variant === "gradient" ? "text-white/90" : "text-muted-foreground"
        )}>
          {title}
        </CardTitle>
        {icon && (
          <div className={cn(
            "p-2 rounded-lg",
            variant === "gradient" ? "bg-white/10" : "bg-muted/10"
          )}>
            {icon}
          </div>
        )}
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between">
          <div>
            <div className={cn(
              "text-2xl font-bold",
              getValueColor()
            )}>
              {value}
            </div>
            {description && (
              <p className={cn(
                "text-xs mt-1",
                variant === "gradient" ? "text-white/70" : "text-muted-foreground"
              )}>
                {description}
              </p>
            )}
          </div>
          {trend && (
            <div className={cn(
              "flex items-center text-xs font-medium",
              trend.isPositive ? "text-success" : "text-warning",
              variant === "gradient" && "text-white"
            )}>
              <span className="mr-1">
                {trend.isPositive ? "↗" : "↘"}
              </span>
              {Math.abs(trend.value)}%
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}