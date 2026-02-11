import { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: number;
  total: number;
  percentage: number;
  project: "Freenet" | "Klarmobil";
  icon?: ReactNode;
  className?: string;
}

export function StatCard({
  title,
  value,
  total,
  percentage,
  project,
  icon,
  className
}: StatCardProps) {
  const isGoodPerformance = percentage > 35;
  const quotaColor = isGoodPerformance ? "success" : "warning";

  return (
    <Card className={cn(
      "transition-all duration-300 hover:shadow-lg hover:scale-[1.02]",
      className
    )}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div className="flex items-center space-x-2">
          {icon && (
            <div className="p-2 rounded-lg bg-muted/10">
              {icon}
            </div>
          )}
          <div>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {title}
            </CardTitle>
            <Badge 
              variant="outline" 
              className={cn(
                "mt-1 text-xs",
                project === "Freenet" ? "border-primary text-primary" : "border-secondary text-secondary"
              )}
            >
              {project}
            </Badge>
          </div>
        </div>
        <Badge 
          className={cn(
            "text-xs font-bold",
            quotaColor === "success" 
              ? "bg-success/10 text-success border-success/20" 
              : "bg-warning/10 text-warning border-warning/20"
          )}
          variant="outline"
        >
          {percentage.toFixed(1)}%
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Verkäufe:</span>
          <span className="text-lg font-bold text-foreground">{value}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Anrufe:</span>
          <span className="text-lg font-bold text-foreground">{total}</span>
        </div>
        
        {/* Progress bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Quote</span>
            <span className={cn(
              "font-medium",
              quotaColor === "success" ? "text-success" : "text-warning"
            )}>
              {percentage.toFixed(1)}% / 35%
            </span>
          </div>
          <div className="w-full bg-muted rounded-full h-2">
            <div
              className={cn(
                "h-2 rounded-full transition-all duration-500",
                quotaColor === "success" ? "bg-success" : "bg-warning"
              )}
              style={{ width: `${Math.min(percentage, 100)}%` }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}