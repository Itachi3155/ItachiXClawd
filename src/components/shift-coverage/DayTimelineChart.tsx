import { HourlyDistribution } from './types';
import { 
  BarChart, 
  Bar, 
  Cell,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  ReferenceLine
} from 'recharts';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getStatusLabel, getStatusIcon, calculateThresholds, getDistributionColor, calculateAverageDistribution } from '@/lib/utils/coverageUtils';

interface DayTimelineChartProps {
  data: HourlyDistribution[];
  onHourClick?: (hour: string) => void;
}

export function DayTimelineChart({ data, onHourClick }: DayTimelineChartProps) {
  const thresholds = calculateThresholds(data);
  const averageDistribution = calculateAverageDistribution(data);
  
  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.[0]) return null;
    
    const hourData = payload[0].payload as HourlyDistribution;
    
    // Calculate distribution percentage based on working agents for this day
    const workingAgentsPercent = hourData.total_agents > 0 
      ? Math.round((hourData.agents_working / hourData.total_agents) * 100)
      : 0;
    
    return (
      <Card className="p-3 shadow-lg border-border">
        <div className="space-y-2">
          <p className="font-semibold text-foreground">{hourData.hourLabel || hourData.hour} Uhr</p>
          
          <div className="space-y-1">
            <p className="text-sm">
              <span className="text-muted-foreground">Arbeiten:</span> <span className="font-bold text-foreground">{hourData.agents_working} / {hourData.total_agents} Agenten</span>
            </p>
            
            <p className="text-sm">
              <span className="text-muted-foreground">Verteilung:</span> <span className="font-bold text-primary">{workingAgentsPercent}%</span>
            </p>
            
            {hourData.required_agents && (
              <>
                <div className="border-t pt-2 mt-2 space-y-1">
                  <p className="text-sm">
                    <span className="text-muted-foreground">Soll:</span> <span className="font-medium text-foreground">{hourData.required_agents} Agenten</span>
                  </p>
                  <p className="text-sm">
                    <span className="text-muted-foreground">Abdeckung:</span> <span 
                      className={`font-bold ${
                        (hourData.coverage_percent || 0) >= 100 ? 'text-green-600' : 
                        (hourData.coverage_percent || 0) >= 85 ? 'text-yellow-600' : 'text-red-600'
                      }`}
                    >
                      {hourData.coverage_percent}%
                    </span>
                  </p>
                </div>
              </>
            )}
            
            {!hourData.required_agents && (
              <p className="text-xs text-muted-foreground border-t pt-2 mt-2">
                Keine Peak-Zeit definiert
              </p>
            )}
          </div>
          
          <Badge 
            variant={
              hourData.status === 'balanced' ? 'default' : 
              hourData.status === 'high' ? 'secondary' : 
              'destructive'
            }
            className="text-xs"
          >
            {getStatusIcon(hourData.status)} {getStatusLabel(hourData.status)}
          </Badge>
        </div>
      </Card>
    );
  };

  const CustomLabel = (props: any) => {
    const { x, y, width, payload } = props;
    if (!payload) return null;
    
    return (
      <text 
        x={x + width / 2} 
        y={y - 5} 
        fill="hsl(var(--foreground))" 
        textAnchor="middle" 
        fontSize={11}
        fontWeight={600}
      >
        {payload.agents_working}/{payload.total_agents}
      </text>
    );
  };

  return (
    <ResponsiveContainer width="100%" height={400}>
      <BarChart 
        data={data}
        onClick={(e) => {
          if (e?.activeLabel && onHourClick) {
            onHourClick(e.activeLabel);
          }
        }}
        className="cursor-pointer"
      >
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
        
        <XAxis 
          dataKey="hourLabel" 
          stroke="hsl(var(--muted-foreground))"
          tick={{ fill: 'hsl(var(--foreground))' }}
          tickLine={{ stroke: 'hsl(var(--border))' }}
        />
        
        <YAxis 
          stroke="hsl(var(--muted-foreground))"
          tick={{ fill: 'hsl(var(--foreground))' }}
          tickLine={{ stroke: 'hsl(var(--border))' }}
          domain={[0, 'auto']}
          label={{ 
            value: 'Agent-Verteilung (%)', 
            angle: -90, 
            position: 'insideLeft',
            style: { fill: 'hsl(var(--foreground))' }
          }}
        />
        
        <Tooltip content={<CustomTooltip />} />
        
        {/* Average reference line */}
        <ReferenceLine 
          y={averageDistribution} 
          stroke="hsl(var(--muted-foreground))" 
          strokeDasharray="5 5" 
          strokeWidth={1.5}
          label={{ 
            value: `Ø ${averageDistribution.toFixed(1)}%`, 
            fill: 'hsl(var(--muted-foreground))', 
            fontSize: 12,
            position: 'right'
          }}
        />
        
        <Bar 
          dataKey="distribution" 
          radius={[8, 8, 0, 0]}
          label={<CustomLabel />}
          animationDuration={800}
          barSize={25}
          maxBarSize={30}
        >
          {data.map((entry, index) => (
            <Cell 
              key={`cell-${index}`} 
              fill={getDistributionColor(entry.status)} 
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
