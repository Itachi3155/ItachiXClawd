import { Sales } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/common/EmptyState';
import { TrendingUp } from 'lucide-react';
import { formatDisplayDate } from '@/lib/utils/dateUtils';
import { 
  formatCurrency, 
  formatPercentage, 
  getCategoryDisplayName 
} from '@/lib/utils/salesUtils';

interface SalesTableProps {
  sales: Sales[];
  loading?: boolean;
  title?: string;
  showAgent?: boolean;
}

export function SalesTable({ 
  sales, 
  loading = false, 
  title = 'Verkaufsdaten',
  showAgent = false 
}: SalesTableProps) {
  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </CardContent>
      </Card>
    );
  }

  if (sales.length === 0) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="Keine Verkaufsdaten gefunden"
        description="Es wurden noch keine Verkaufsdaten erfasst."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Kategorie</TableHead>
                {showAgent && <TableHead>Agent</TableHead>}
                <TableHead className="text-right">Anrufe</TableHead>
                <TableHead className="text-right">Sales</TableHead>
                <TableHead className="text-right">Stornos</TableHead>
                <TableHead className="text-right">CR</TableHead>
                <TableHead className="text-right">NCR</TableHead>
                <TableHead className="text-right">Bonus</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sales.map((sale) => (
                <TableRow key={sale.id}>
                  <TableCell className="font-medium">
                    {formatDisplayDate(sale.date)}
                  </TableCell>
                  <TableCell>
                    <Badge 
                      variant={sale.category === 'freenet' ? 'default' : 'secondary'}
                      className={sale.category === 'klarmobil' ? 'bg-klarmobil text-klarmobil-foreground' : ''}
                    >
                      {getCategoryDisplayName(sale.category)}
                    </Badge>
                  </TableCell>
                  {showAgent && (
                    <TableCell>
                      {/* You might want to fetch agent name here */}
                      Agent {sale.agent_id.slice(0, 8)}...
                    </TableCell>
                  )}
                  <TableCell className="text-right">{sale.calls}</TableCell>
                  <TableCell className="text-right">{sale.sales}</TableCell>
                  <TableCell className="text-right">{sale.cancellations}</TableCell>
                  <TableCell className="text-right">
                    {formatPercentage(sale.conversion_rate)}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className={`${
                      sale.netto_conversion_rate > 35 ? 'text-success font-semibold' :
                      sale.netto_conversion_rate >= 30 ? 'text-warning font-semibold' :
                      'text-destructive'
                    }`}>
                      {formatPercentage(sale.netto_conversion_rate)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {formatCurrency(sale.bonus_amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}