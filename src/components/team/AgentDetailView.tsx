import { useState, useEffect } from "react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Phone, Target, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart, Bar } from "recharts";

interface AgentDetailViewProps {
  agentId: string;
  agentName?: string;
  selectedMonth: Date;
  onBack: () => void;
}

interface DailySalesData {
  date: string;
  klarmobil_calls: number;
  freenet_calls: number;
  klarmobil_netto_sales: number;
  freenet_netto_sales: number;
  klarmobil_ncr: number;
  freenet_ncr: number;
  total_calls: number;
  total_netto_sales: number;
}

interface AgentInfo {
  name: string;
  email: string;
}

export default function AgentDetailView({ agentId, agentName, selectedMonth, onBack }: AgentDetailViewProps) {
  const [dailyData, setDailyData] = useState<DailySalesData[]>([]);
  const [agentInfo, setAgentInfo] = useState<AgentInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAgentDetailData();
  }, [agentId, selectedMonth]);

  const fetchAgentDetailData = async () => {
    try {
      setLoading(true);

      // Fetch agent info
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('name, email')
        .eq('id', agentId)
        .maybeSingle();

      if (agentError) {
        console.error('Error fetching agent data:', agentError);
        throw agentError;
      }
      
      if (!agentData) {
        console.warn('Agent not found with ID:', agentId);
        setAgentInfo({ 
          name: agentName || 'Agent nicht gefunden', 
          email: '' 
        });
      } else {
        setAgentInfo(agentData);
      }

      // Generate all days in the month
      const monthStart = startOfMonth(selectedMonth);
      const monthEnd = endOfMonth(selectedMonth);
      const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

      // Fetch sales data for the month
      const { data: salesData, error: salesError } = await supabase
        .from('sales')
        .select('date, category, calls, sales, cancellations')
        .eq('agent_id', agentId)
        .in('category', ['klarmobil', 'freenet'])
        .gte('date', format(monthStart, 'yyyy-MM-dd'))
        .lte('date', format(monthEnd, 'yyyy-MM-dd'));

      if (salesError) throw salesError;

      // Process daily data
      const dailyDataMap = new Map<string, DailySalesData>();

      // Initialize all days with zero values
      daysInMonth.forEach(day => {
        const dateStr = format(day, 'yyyy-MM-dd');
        dailyDataMap.set(dateStr, {
          date: dateStr,
          klarmobil_calls: 0,
          freenet_calls: 0,
          klarmobil_netto_sales: 0,
          freenet_netto_sales: 0,
          klarmobil_ncr: 0,
          freenet_ncr: 0,
          total_calls: 0,
          total_netto_sales: 0
        });
      });

      // Aggregate sales data by date and category
      salesData?.forEach(sale => {
        const dateStr = sale.date;
        let existing = dailyDataMap.get(dateStr);
        
        if (!existing) {
          existing = {
            date: dateStr,
            klarmobil_calls: 0,
            freenet_calls: 0,
            klarmobil_netto_sales: 0,
            freenet_netto_sales: 0,
            klarmobil_ncr: 0,
            freenet_ncr: 0,
            total_calls: 0,
            total_netto_sales: 0
          };
          dailyDataMap.set(dateStr, existing);
        }

        const nettoSales = (Number(sale.sales) || 0) - (Number(sale.cancellations) || 0);
        const calls = Number(sale.calls) || 0;

        if (sale.category === 'klarmobil') {
          existing.klarmobil_calls += calls;
          existing.klarmobil_netto_sales += nettoSales;
        } else if (sale.category === 'freenet') {
          existing.freenet_calls += calls;
          existing.freenet_netto_sales += nettoSales;
        }

        // Recalculate totals and NCR
        existing.total_calls = existing.klarmobil_calls + existing.freenet_calls;
        existing.total_netto_sales = existing.klarmobil_netto_sales + existing.freenet_netto_sales;
        existing.klarmobil_ncr = existing.klarmobil_calls > 0 ? (existing.klarmobil_netto_sales / existing.klarmobil_calls) * 100 : 0;
        existing.freenet_ncr = existing.freenet_calls > 0 ? (existing.freenet_netto_sales / existing.freenet_calls) * 100 : 0;
      });

      const sortedDailyData = Array.from(dailyDataMap.values())
        .sort((a, b) => a.date.localeCompare(b.date));

      console.log('Agent Detail Data:', {
        agentId,
        selectedMonth: format(selectedMonth, 'yyyy-MM'),
        salesDataLength: salesData?.length || 0,
        dailyDataLength: sortedDailyData.length,
        activeDays: sortedDailyData.filter(day => day.total_calls > 0 || day.total_netto_sales > 0).length
      });

      setDailyData(sortedDailyData);
    } catch (error) {
      console.error('Error fetching agent detail data:', error);
      toast({
        title: "Fehler",
        description: "Agenten-Daten konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const totalStats = dailyData.reduce((acc, day) => ({
    totalKlarmobilCalls: acc.totalKlarmobilCalls + day.klarmobil_calls,
    totalFreenetCalls: acc.totalFreenetCalls + day.freenet_calls,
    totalKlarmobilSales: acc.totalKlarmobilSales + day.klarmobil_netto_sales,
    totalFreenetSales: acc.totalFreenetSales + day.freenet_netto_sales
  }), {
    totalKlarmobilCalls: 0,
    totalFreenetCalls: 0,
    totalKlarmobilSales: 0,
    totalFreenetSales: 0
  });

  // Calculate overall NCR
  const overallKlarmobilNCR = totalStats.totalKlarmobilCalls > 0 ? (totalStats.totalKlarmobilSales / totalStats.totalKlarmobilCalls) * 100 : 0;
  const overallFreenetNCR = totalStats.totalFreenetCalls > 0 ? (totalStats.totalFreenetSales / totalStats.totalFreenetCalls) * 100 : 0;

  // Prepare chart data - only include days with activity
  const chartData = dailyData
    .filter(day => day.total_calls > 0 || day.total_netto_sales > 0)
    .map(day => ({
      day: format(new Date(day.date), 'dd.MM'),
      'Klarmobil Calls': day.klarmobil_calls,
      'Freenet Calls': day.freenet_calls,
      'Klarmobil Sales': day.klarmobil_netto_sales,
      'Freenet Sales': day.freenet_netto_sales
    }));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Zurück
        </Button>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {agentInfo?.name || 'Lade Agent-Daten...'}
          </h1>
          <p className="text-muted-foreground">{format(selectedMonth, 'MMMM yyyy')}</p>
        </div>
      </div>

      {/* Monthly Summary */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-6">
        {/* Klarmobil Section */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Calls Klarmobil</CardTitle>
            <Phone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalStats.totalKlarmobilCalls.toLocaleString()}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Netto-Sales Klarmobil</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-klarmobil">{totalStats.totalKlarmobilSales}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">NCR Klarmobil</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${(overallKlarmobilNCR || 0) >= 35 ? 'text-green-600' : (overallKlarmobilNCR || 0) >= 30 ? 'text-yellow-600' : 'text-red-600'}`}>
              {(overallKlarmobilNCR || 0).toFixed(1)}%
            </div>
          </CardContent>
        </Card>

        {/* Freenet Section */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Calls Freenet</CardTitle>
            <Phone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalStats.totalFreenetCalls.toLocaleString()}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Netto-Sales Freenet</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{totalStats.totalFreenetSales}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">NCR Freenet</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${(overallFreenetNCR || 0) >= 35 ? 'text-green-600' : (overallFreenetNCR || 0) >= 30 ? 'text-yellow-600' : 'text-red-600'}`}>
              {(overallFreenetNCR || 0).toFixed(1)}%
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Phone className="h-5 w-5" />
              Calls pro Tag
            </CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <div className="text-center py-8">
                <Phone className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">Keine Call-Daten für diesen Monat</p>
              </div>
            ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="Klarmobil Calls" stroke="hsl(25 95% 53%)" strokeWidth={2} />
                <Line type="monotone" dataKey="Freenet Calls" stroke="#10b981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5" />
              Netto-Sales pro Tag
            </CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <div className="text-center py-8">
                <Target className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">Keine Sales-Daten für diesen Monat</p>
              </div>
            ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="Klarmobil Sales" fill="hsl(25 95% 53%)" />
                <Bar dataKey="Freenet Sales" fill="#10b981" />
              </BarChart>
            </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Daily Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Tägliche Aufschlüsselung
          </CardTitle>
        </CardHeader>
          <CardContent>
            {dailyData.filter(day => day.total_calls > 0 || day.total_netto_sales > 0).length === 0 ? (
              <div className="text-center py-8">
                <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">Keine Daten für diesen Monat</h3>
                <p className="text-muted-foreground">
                  Für {agentInfo?.name} sind noch keine Sales-Daten für {format(selectedMonth, 'MMMM yyyy')} vorhanden.
                </p>
              </div>
            ) : (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead>
                  <TableHead className="text-center">Calls Klarmobil</TableHead>
                  <TableHead className="text-center">Calls Freenet</TableHead>
                  <TableHead className="text-center">Netto-Sales Klarmobil</TableHead>
                  <TableHead className="text-center">Netto-Sales Freenet</TableHead>
                  <TableHead className="text-center">NCR Klarmobil</TableHead>
                  <TableHead className="text-center">NCR Freenet</TableHead>
                  <TableHead className="text-center">Gesamt Calls</TableHead>
                  <TableHead className="text-center">Gesamt Netto-Sales</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyData
                  .filter(day => day.total_calls > 0 || day.total_netto_sales > 0) // Only show days with activity
                  .map(day => (
                  <TableRow key={day.date}>
                    <TableCell className="font-medium">
                      {format(new Date(day.date), 'dd.MM.yyyy')}
                    </TableCell>
                    <TableCell className="text-center">{day.klarmobil_calls}</TableCell>
                    <TableCell className="text-center">{day.freenet_calls}</TableCell>
                    <TableCell className="text-center">
                      <span className="text-klarmobil font-semibold">{day.klarmobil_netto_sales}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-green-600 font-semibold">{day.freenet_netto_sales}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className={`font-semibold ${(day.klarmobil_ncr || 0) >= 35 ? 'text-green-600' : (day.klarmobil_ncr || 0) >= 30 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {(day.klarmobil_ncr || 0).toFixed(1)}%
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className={`font-semibold ${(day.freenet_ncr || 0) >= 35 ? 'text-green-600' : (day.freenet_ncr || 0) >= 30 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {(day.freenet_ncr || 0).toFixed(1)}%
                      </span>
                    </TableCell>
                    <TableCell className="text-center font-semibold">{day.total_calls}</TableCell>
                    <TableCell className="text-center font-bold">{day.total_netto_sales}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        </CardContent>
      </Card>
    </div>
  );
}