import React, { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { Trophy, TrendingUp, TrendingDown, UserX, AlertTriangle, UserCheck } from "lucide-react";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface AgentRanking {
  agent_id: string;
  agent_name: string;
  agent_email: string;
  ncr_average: number;
  position: number;
  distance_to_above?: number;
  distance_to_below?: number;
  is_disqualified: boolean;
  disqualification_reason?: string;
  trend?: 'up' | 'down' | 'same';
}

export default function Ranking() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rankings, setRankings] = useState<AgentRanking[]>([]);
  const [loading, setLoading] = useState(true);
  const [disqualifyDialog, setDisqualifyDialog] = useState<{ open: boolean; agent?: AgentRanking }>({ open: false });
  const [disqualificationReason, setDisqualificationReason] = useState("");

  useEffect(() => {
    if (user) {
      fetchRankingData();
    }
  }, [user]);

  const fetchRankingData = async () => {
    try {
      setLoading(true);
      
      // Use the existing function to get agents for teamleader
      const { data: agentsData, error: agentsError } = await supabase
        .rpc('get_agents_for_teamleader');

      if (agentsError) {
        console.error('Error fetching agents:', agentsError);
        return;
      }

      if (!agentsData || agentsData.length === 0) {
        console.log('No agents found for this teamleader');
        setRankings([]);
        return;
      }

      console.log('Found agents:', agentsData);

      const agentIds = agentsData.map((agent: any) => agent.agent_id);
      
      // Get current month's sales data
      const currentDate = new Date();
      const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const monthEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);

      const { data: salesData, error: salesError } = await supabase
        .from('sales')
        .select(`
          agent_id,
          category,
          calls,
          sales,
          cancellations,
          netto_conversion_rate
        `)
        .in('agent_id', agentIds)
        .gte('date', monthStart.toISOString().split('T')[0])
        .lte('date', monthEnd.toISOString().split('T')[0]);

      if (salesError) {
        console.error('Error fetching sales data:', salesError);
        return;
      }

      console.log('Found sales data:', salesData?.length || 0);

      // Create agent map for names and emails
      const agentsMap = new Map(
        agentsData.map((agent: any) => [agent.agent_id, { 
          name: agent.agent_name, 
          email: agent.agent_email 
        }])
      );

      // Calculate NCR average for each agent
      const agentStats = new Map<string, { 
        name: string; 
        email: string;
        freenet_ncr: number[]; 
        klarmobil_ncr: number[];
        totalCalls: number;
        totalSales: number;
        totalCancellations: number;
      }>();

      // Initialize all agents
      agentIds.forEach(agentId => {
        const agentInfo = agentsMap.get(agentId);
        if (agentInfo) {
          agentStats.set(agentId, {
            name: agentInfo.name,
            email: agentInfo.email,
            freenet_ncr: [],
            klarmobil_ncr: [],
            totalCalls: 0,
            totalSales: 0,
            totalCancellations: 0
          });
        }
      });

      // Process sales data
      salesData?.forEach(sale => {
        const agentId = sale.agent_id;
        if (!agentStats.has(agentId)) return;

        const stats = agentStats.get(agentId)!;
        
        // Add to totals for overall calculation
        stats.totalCalls += sale.calls || 0;
        stats.totalSales += sale.sales || 0;
        stats.totalCancellations += sale.cancellations || 0;
        
        // Add NCR by category
        if (sale.category === 'freenet') {
          stats.freenet_ncr.push(sale.netto_conversion_rate || 0);
        } else if (sale.category === 'klarmobil') {
          stats.klarmobil_ncr.push(sale.netto_conversion_rate || 0);
        }
      });

      // Calculate rankings
      const rankings: AgentRanking[] = [];

      agentStats.forEach((stats, agentId) => {
        // Calculate average NCR for each category
        const freenetAvg = stats.freenet_ncr.length > 0 
          ? stats.freenet_ncr.reduce((a, b) => a + b, 0) / stats.freenet_ncr.length 
          : 0;
        const klarmobilAvg = stats.klarmobil_ncr.length > 0 
          ? stats.klarmobil_ncr.reduce((a, b) => a + b, 0) / stats.klarmobil_ncr.length 
          : 0;
        
        // Overall NCR: (Freenet NCR + Klarmobil NCR) / 2
        // If agent has no data in one category, use only the available category
        let overallNCR = 0;
        if (freenetAvg > 0 && klarmobilAvg > 0) {
          overallNCR = (freenetAvg + klarmobilAvg) / 2;
        } else if (freenetAvg > 0) {
          overallNCR = freenetAvg;
        } else if (klarmobilAvg > 0) {
          overallNCR = klarmobilAvg;
        }
        
        rankings.push({
          agent_id: agentId,
          agent_name: stats.name,
          agent_email: stats.email,
          ncr_average: overallNCR,
          position: 0, // Will be set after sorting
          is_disqualified: false,
          trend: Math.random() > 0.5 ? 'up' : 'down' // Placeholder for trend
        });
      });

      // Sort by NCR and assign positions
      rankings.sort((a, b) => b.ncr_average - a.ncr_average);
      rankings.forEach((ranking, index) => {
        ranking.position = index + 1;
        // Calculate distance to adjacent positions
        if (index > 0) {
          ranking.distance_to_above = rankings[index - 1].ncr_average - ranking.ncr_average;
        }
        if (index < rankings.length - 1) {
          ranking.distance_to_below = ranking.ncr_average - rankings[index + 1].ncr_average;
        }
      });

      console.log('Final rankings:', rankings);
      setRankings(rankings);

    } catch (error) {
      console.error('Error fetching ranking data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDisqualify = async () => {
    if (!disqualifyDialog.agent || !disqualificationReason.trim()) {
      toast({
        title: "Fehler",
        description: "Bitte geben Sie eine Begründung ein.",
        variant: "destructive",
      });
      return;
    }

    try {
      // TODO: Implement disqualification in database
      // For now, just update the local state
      const updatedRankings = rankings.map(ranking => 
        ranking.agent_id === disqualifyDialog.agent!.agent_id 
          ? { ...ranking, is_disqualified: true, disqualification_reason: disqualificationReason }
          : ranking
      );
      
      setRankings(updatedRankings);
      setDisqualifyDialog({ open: false });
      setDisqualificationReason("");
      
      toast({
        title: "Agent disqualifiziert",
        description: `${disqualifyDialog.agent.agent_name} wurde erfolgreich disqualifiziert.`,
      });
    } catch (error) {
      console.error('Error disqualifying agent:', error);
      toast({
        title: "Fehler",
        description: "Agent konnte nicht disqualifiziert werden.",
        variant: "destructive",
      });
    }
  };

  const handleRequalify = async (agent: AgentRanking) => {
    try {
      // TODO: Implement requalification in database
      // For now, just update the local state
      const updatedRankings = rankings.map(ranking => 
        ranking.agent_id === agent.agent_id 
          ? { ...ranking, is_disqualified: false, disqualification_reason: undefined }
          : ranking
      );
      
      setRankings(updatedRankings);
      
      toast({
        title: "Agent reaktiviert",
        description: `${agent.agent_name} wurde erfolgreich reaktiviert.`,
      });
    } catch (error) {
      console.error('Error requalifying agent:', error);
      toast({
        title: "Fehler",
        description: "Agent konnte nicht reaktiviert werden.",
        variant: "destructive",
      });
    }
  };

  const getRankColor = (position: number) => {
    if (position === 1) return "text-yellow-600";
    if (position === 2) return "text-gray-600";
    if (position === 3) return "text-amber-600";
    return "text-muted-foreground";
  };

  const getRankIcon = (position: number) => {
    if (position <= 3) return Trophy;
    return null;
  };

  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 md:space-y-6">
        <AgentPageHeader
          title="Team Ranking"
          subtitle={`Aktueller Monat - ${format(new Date(), 'MMMM yyyy', { locale: de })}`}
          icon={Trophy}
        />

        {/* Podium Display for Top 3 */}
        {rankings.length > 0 && (
          <Card>
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="flex items-center gap-2 text-lg md:text-xl">
                <Trophy className="h-5 w-5" />
                Podium
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 md:p-6 pt-0">
              <div className="flex justify-center items-end gap-8 mb-8">
                {/* 2nd Place */}
                {rankings[1] && (
                  <div className="flex flex-col items-center">
                    <div className="w-20 h-16 bg-gray-400 rounded-t flex items-center justify-center text-white font-bold text-xl mb-3 shadow-lg">
                      2
                    </div>
                    <div className="text-center">
                      <p className="font-semibold text-base">{rankings[1].agent_name}</p>
                      <p className="text-sm text-muted-foreground">{formatPercentage(rankings[1].ncr_average)}</p>
                      <Badge variant="secondary" className="mt-1">Silber</Badge>
                    </div>
                  </div>
                )}
                
                {/* 1st Place */}
                {rankings[0] && (
                  <div className="flex flex-col items-center">
                    <div className="w-24 h-20 bg-gradient-to-b from-yellow-400 to-yellow-600 rounded-t flex items-center justify-center text-white font-bold text-2xl mb-3 shadow-xl">
                      <Trophy className="h-8 w-8" />
                    </div>
                    <div className="text-center">
                      <p className="font-bold text-lg">{rankings[0].agent_name}</p>
                      <p className="text-base text-muted-foreground">{formatPercentage(rankings[0].ncr_average)}</p>
                      <Badge className="mt-1 bg-yellow-500 hover:bg-yellow-600">Sieger 🏆</Badge>
                    </div>
                  </div>
                )}
                
                {/* 3rd Place */}
                {rankings[2] && (
                  <div className="flex flex-col items-center">
                    <div className="w-18 h-12 bg-amber-600 rounded-t flex items-center justify-center text-white font-bold text-lg mb-3 shadow-lg">
                      3
                    </div>
                    <div className="text-center">
                      <p className="font-semibold text-base">{rankings[2].agent_name}</p>
                      <p className="text-sm text-muted-foreground">{formatPercentage(rankings[2].ncr_average)}</p>
                      <Badge variant="outline" className="mt-1 border-amber-600 text-amber-600">Bronze</Badge>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Full Rankings Table */}
        <Card>
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="flex items-center gap-2 text-lg md:text-xl">
              <Trophy className="h-5 w-5" />
              Vollständiges Ranking
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 md:p-6 pt-0">
            <div className="space-y-3 md:space-y-4">
              {rankings.map((agent, index) => {
                const RankIcon = getRankIcon(agent.position);
                
                return (
                  <div
                    key={agent.agent_id}
                    className={`p-3 md:p-4 lg:p-6 rounded-lg border transition-all duration-200 hover:shadow-md ${
                      agent.is_disqualified 
                        ? 'bg-muted/30 border-muted opacity-70' 
                        : index < 3 
                          ? 'bg-gradient-to-r from-yellow-50 to-transparent border-yellow-200'
                          : 'bg-card hover:bg-accent/30 border-border hover:border-primary/20'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
                      {/* Mobile Layout: Stack vertically */}
                      <div className="flex items-center justify-between lg:justify-start lg:flex-1 gap-4">
                        {/* Rank */}
                        <div className={`flex items-center gap-2 min-w-[60px] lg:min-w-[80px] ${getRankColor(agent.position)}`}>
                          {RankIcon && <RankIcon className="h-4 w-4 lg:h-5 lg:w-5" />}
                          <span className="text-lg lg:text-xl font-bold">
                            {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${agent.position}`}
                          </span>
                        </div>

                        {/* Agent Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                            <h3 className="font-semibold text-sm lg:text-base truncate">{agent.agent_name}</h3>
                            {agent.is_disqualified && (
                              <Badge variant="destructive" className="text-xs w-fit">
                                Disqualifiziert
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs lg:text-sm text-muted-foreground truncate">{agent.agent_email}</p>
                          {agent.disqualification_reason && (
                            <p className="text-xs text-red-600 mt-1 line-clamp-2">
                              Grund: {agent.disqualification_reason}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Desktop Performance & Distance - Hidden on mobile */}
                      <div className="hidden lg:flex lg:items-center lg:gap-6">
                        {/* Performance */}
                        <div className="text-center min-w-[100px]">
                          <p className="text-xl font-bold">{formatPercentage(agent.ncr_average)}</p>
                          <div className="flex items-center justify-center gap-1 mt-1">
                            {agent.trend === 'up' && <TrendingUp className="h-4 w-4 text-green-600" />}
                            {agent.trend === 'down' && <TrendingDown className="h-4 w-4 text-red-600" />}
                          </div>
                        </div>

                        {/* Distance to Adjacent */}
                        <div className="text-center min-w-[120px]">
                          <div className="flex flex-col gap-1">
                            {agent.distance_to_above !== undefined && (
                              <Badge variant="outline" className="text-red-700 border-red-300 text-xs px-2 py-1">
                                ↑ -{formatPercentage(agent.distance_to_above)}
                              </Badge>
                            )}
                            {agent.distance_to_below !== undefined && (
                              <Badge variant="outline" className="text-green-700 border-green-300 text-xs px-2 py-1">
                                ↓ +{formatPercentage(agent.distance_to_below)}
                              </Badge>
                            )}
                            {agent.position === 1 && (
                              <Badge variant="outline" className="text-yellow-700 border-yellow-300 text-xs px-2 py-1">
                                👑 Führend
                              </Badge>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2">
                          {!agent.is_disqualified ? (
                            <Dialog 
                              open={disqualifyDialog.open && disqualifyDialog.agent?.agent_id === agent.agent_id}
                              onOpenChange={(open) => {
                                if (open) {
                                  setDisqualifyDialog({ open: true, agent });
                                } else {
                                  setDisqualifyDialog({ open: false });
                                  setDisqualificationReason("");
                                }
                              }}
                            >
                              <DialogTrigger asChild>
                                <Button variant="destructive" size="sm" className="px-2 lg:px-4">
                                  <UserX className="h-4 w-4 lg:mr-1" />
                                  <span className="hidden lg:inline">Disqualifizieren</span>
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="sm:max-w-[425px] mx-4">
                                <DialogHeader>
                                  <DialogTitle className="flex items-center gap-2">
                                    <AlertTriangle className="h-5 w-5 text-destructive" />
                                    Agenten disqualifizieren
                                  </DialogTitle>
                                  <DialogDescription>
                                    Sie sind dabei, {agent.agent_name} vom aktuellen Ranking zu disqualifizieren. 
                                    Bitte geben Sie eine Begründung an.
                                  </DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4">
                                  <div>
                                    <Label htmlFor="reason">Begründung *</Label>
                                    <Textarea
                                      id="reason"
                                      placeholder="Grund für die Disqualifikation eingeben..."
                                      value={disqualificationReason}
                                      onChange={(e) => setDisqualificationReason(e.target.value)}
                                      className="mt-1"
                                    />
                                  </div>
                                </div>
                                <DialogFooter className="flex-col sm:flex-row gap-2">
                                  <Button 
                                    variant="outline" 
                                    onClick={() => {
                                      setDisqualifyDialog({ open: false });
                                      setDisqualificationReason("");
                                    }}
                                    className="w-full sm:w-auto"
                                  >
                                    Abbrechen
                                  </Button>
                                  <Button 
                                    variant="destructive" 
                                    onClick={handleDisqualify}
                                    className="w-full sm:w-auto"
                                    disabled={!disqualificationReason.trim()}
                                  >
                                    <UserX className="h-4 w-4 mr-2" />
                                    Disqualifizieren
                                  </Button>
                                </DialogFooter>
                              </DialogContent>
                            </Dialog>
                          ) : (
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={() => handleRequalify(agent)}
                              className="px-2 lg:px-4"
                            >
                              <UserCheck className="h-4 w-4 lg:mr-1" />
                              <span className="hidden lg:inline">Reaktivieren</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Mobile Performance Info */}
                    <div className="lg:hidden border-t pt-3 mt-3">
                      <div className="flex justify-between items-center">
                        <div className="text-center">
                          <p className="text-lg font-bold">{formatPercentage(agent.ncr_average)}</p>
                          <p className="text-xs text-muted-foreground">NCR</p>
                        </div>
                        <div className="flex gap-2">
                          {!agent.is_disqualified ? (
                            <Dialog 
                              open={disqualifyDialog.open && disqualifyDialog.agent?.agent_id === agent.agent_id}
                              onOpenChange={(open) => {
                                if (open) {
                                  setDisqualifyDialog({ open: true, agent });
                                } else {
                                  setDisqualifyDialog({ open: false });
                                  setDisqualificationReason("");
                                }
                              }}
                            >
                              <DialogTrigger asChild>
                                <Button variant="destructive" size="sm">
                                  <UserX className="h-4 w-4" />
                                </Button>
                              </DialogTrigger>
                            </Dialog>
                          ) : (
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={() => handleRequalify(agent)}
                            >
                              <UserCheck className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}