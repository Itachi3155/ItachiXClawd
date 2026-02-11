import { Sales } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, Phone, Target, Award } from 'lucide-react';
import { 
  calculateConversionRate, 
  calculateNettoConversionRate, 
  calculateBonusAmount,
  formatCurrency,
  formatPercentage,
  getBonusTier
} from '@/lib/utils/salesUtils';

interface SalesStatsCardProps {
  sales: Sales[];
  period?: string;
}

export function SalesStatsCard({ sales, period = 'Gesamt' }: SalesStatsCardProps) {
  const totals = sales.reduce(
    (acc, sale) => ({
      calls: acc.calls + sale.calls,
      sales: acc.sales + sale.sales,
      cancellations: acc.cancellations + sale.cancellations,
    }),
    { calls: 0, sales: 0, cancellations: 0 }
  );

  const conversionRate = calculateConversionRate(totals.sales, totals.calls);
  const nettoConversionRate = calculateNettoConversionRate(totals.sales, totals.cancellations, totals.calls);
  const bonusAmount = calculateBonusAmount(totals.sales, totals.cancellations, totals.calls);
  const bonusTier = getBonusTier(nettoConversionRate);

  const getBonusTierVariant = (tier: string) => {
    switch (tier) {
      case 'high': return 'default' as const;
      case 'medium': return 'secondary' as const;
      default: return 'outline' as const;
    }
  };

  const stats = [
    {
      title: 'Anrufe',
      value: totals.calls.toLocaleString(),
      icon: Phone,
      color: 'text-blue-600',
    },
    {
      title: 'Conversion Rate',
      value: formatPercentage(conversionRate),
      icon: TrendingUp,
      color: 'text-green-600',
    },
    {
      title: 'Netto CR',
      value: formatPercentage(nettoConversionRate),
      icon: Target,
      color: 'text-purple-600',
    },
    {
      title: 'Bonus',
      value: formatCurrency(bonusAmount),
      icon: Award,
      color: 'text-yellow-600',
    },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Verkaufs-Statistiken ({period})</CardTitle>
          <Badge variant={getBonusTierVariant(bonusTier)}>
            {bonusTier === 'high' && 'Top Performer'}
            {bonusTier === 'medium' && 'Gut'}
            {bonusTier === 'low' && 'Ausbaufähig'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats.map((stat) => (
            <div key={stat.title} className="text-center space-y-2">
              <div className={`flex justify-center ${stat.color}`}>
                <stat.icon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-2xl font-bold">{stat.value}</p>
                <p className="text-sm text-muted-foreground">{stat.title}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-lg font-semibold text-blue-600">{totals.sales}</p>
            <p className="text-sm text-muted-foreground">Sales</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-red-600">{totals.cancellations}</p>
            <p className="text-sm text-muted-foreground">Stornos</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-green-600">{totals.sales - totals.cancellations}</p>
            <p className="text-sm text-muted-foreground">Netto Sales</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}