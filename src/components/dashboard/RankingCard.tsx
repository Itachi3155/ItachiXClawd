import React, { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Trophy, TrendingUp, TrendingDown, Medal } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useNavigate } from "react-router-dom";

interface RankingData {
  position: number;
  ncr_average: number;
  trend: 'up' | 'down' | 'same';
  totalParticipants: number;
}

export function RankingCard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [ranking, setRanking] = useState<RankingData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchRankingData();
    }
  }, [user]);

  const fetchRankingData = async () => {
    try {
      // Get current user's ID in the users table
      const { data: currentUser, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', user?.id)
        .single();

      if (userError || !currentUser) return;

      // Get user's project(s)
      const { data: userProjects, error: projectError } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', currentUser.id);

      if (projectError || !userProjects || userProjects.length === 0) return;

      const projectId = userProjects[0].project_id;

      // Get all agents in the same project
      const { data: projectAgents, error: agentsError } = await supabase
        .from('project_agents')
        .select('agent_id')
        .eq('project_id', projectId);

      if (agentsError) return;

      const agentIds = projectAgents?.map(pa => pa.agent_id) || [];
      
      // Fetch sales data for project agents from last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const { data: salesData, error: salesError } = await supabase
        .from('sales')
        .select(`
          agent_id,
          category,
          netto_conversion_rate
        `)
        .in('agent_id', agentIds)
        .gte('date', thirtyDaysAgo.toISOString().split('T')[0]);

      if (salesError) return;

      // Calculate NCR average for each agent
      const agentStats = new Map<string, { 
        freenet_ncr: number[]; 
        klarmobil_ncr: number[];
      }>();

      // Initialize all project agents
      agentIds.forEach(agentId => {
        agentStats.set(agentId, {
          freenet_ncr: [],
          klarmobil_ncr: []
        });
      });

      salesData?.forEach(sale => {
        const agentId = sale.agent_id;
        if (!agentStats.has(agentId)) return;

        const stats = agentStats.get(agentId)!;
        if (sale.category === 'freenet') {
          stats.freenet_ncr.push(sale.netto_conversion_rate || 0);
        } else if (sale.category === 'klarmobil') {
          stats.klarmobil_ncr.push(sale.netto_conversion_rate || 0);
        }
      });

      // Calculate rankings
      const rankings: { agent_id: string; ncr_average: number }[] = [];

      agentStats.forEach((stats, agentId) => {
        const freenetAvg = stats.freenet_ncr.length > 0 
          ? stats.freenet_ncr.reduce((a, b) => a + b, 0) / stats.freenet_ncr.length 
          : 0;
        const klarmobilAvg = stats.klarmobil_ncr.length > 0 
          ? stats.klarmobil_ncr.reduce((a, b) => a + b, 0) / stats.klarmobil_ncr.length 
          : 0;
        
        const overallNCR = (freenetAvg + klarmobilAvg) / 2;
        
        rankings.push({
          agent_id: agentId,
          ncr_average: overallNCR
        });
      });

      // Sort by NCR and find user's position
      rankings.sort((a, b) => b.ncr_average - a.ncr_average);
      const userRankIndex = rankings.findIndex(r => r.agent_id === currentUser.id);
      
      if (userRankIndex !== -1) {
        setRanking({
          position: userRankIndex + 1,
          ncr_average: rankings[userRankIndex].ncr_average,
          trend: Math.random() > 0.5 ? 'up' : 'down', // Placeholder
          totalParticipants: rankings.length
        });
      }

    } catch (error) {
      console.error('Error fetching ranking data:', error);
    } finally {
      setLoading(false);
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
    return Medal;
  };

  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  if (loading) {
    return (
      <Card className="relative overflow-hidden bg-gradient-to-br from-blue-50 via-purple-50 to-indigo-50 dark:from-blue-950/30 dark:via-purple-950/30 dark:to-indigo-950/30 border border-blue-200/50 dark:border-blue-800/30">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-indigo-500"></div>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            Dein Platz
          </CardTitle>
          <div className="p-2 rounded-full bg-gradient-to-br from-blue-100 to-purple-100 dark:from-blue-900/50 dark:to-purple-900/50">
            <Trophy className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2">
            <div className="h-6 w-20 bg-gradient-to-r from-blue-200 to-purple-200 dark:from-blue-800 dark:to-purple-800 animate-pulse rounded"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!ranking) {
    return (
      <Card className="relative overflow-hidden bg-gradient-to-br from-gray-50 via-slate-50 to-gray-50 dark:from-gray-950/30 dark:via-slate-950/30 dark:to-gray-950/30 border border-gray-200/50 dark:border-gray-800/30">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-gray-400 to-slate-400"></div>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Dein Platz</CardTitle>
          <div className="p-2 rounded-full bg-gradient-to-br from-gray-100 to-slate-100 dark:from-gray-900/50 dark:to-slate-900/50">
            <Trophy className="h-4 w-4 text-gray-400" />
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Keine Daten verfügbar</p>
        </CardContent>
      </Card>
    );
  }

  const getRankGradient = (position: number) => {
    if (position === 1) return "from-yellow-400 via-amber-400 to-yellow-500";
    if (position === 2) return "from-gray-300 via-gray-400 to-gray-500";
    if (position === 3) return "from-amber-400 via-orange-400 to-amber-500";
    return "from-blue-500 via-purple-500 to-indigo-500";
  };

  const getRankBgGradient = (position: number) => {
    if (position === 1) return "from-yellow-50 via-amber-50 to-yellow-50 dark:from-yellow-950/30 dark:via-amber-950/30 dark:to-yellow-950/30";
    if (position === 2) return "from-gray-50 via-slate-50 to-gray-50 dark:from-gray-950/30 dark:via-slate-950/30 dark:to-gray-950/30";
    if (position === 3) return "from-amber-50 via-orange-50 to-amber-50 dark:from-amber-950/30 dark:via-orange-950/30 dark:to-amber-950/30";
    return "from-blue-50 via-purple-50 to-indigo-50 dark:from-blue-950/30 dark:via-purple-950/30 dark:to-indigo-950/30";
  };

  return (
    <Card className={`relative overflow-hidden bg-gradient-to-br ${getRankBgGradient(ranking.position)} border border-opacity-50 animate-fade-in hover-scale transition-all duration-300 shadow-lg hover:shadow-xl`}>
      <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${getRankGradient(ranking.position)}`}></div>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className={`text-sm font-medium bg-gradient-to-r ${getRankGradient(ranking.position)} bg-clip-text text-transparent`}>
          Dein Platz
        </CardTitle>
        <div className={`p-2 rounded-full bg-gradient-to-br ${getRankBgGradient(ranking.position)} ring-1 ring-opacity-20 ${ranking.position <= 3 ? 'ring-yellow-400' : 'ring-blue-400'}`}>
          <Trophy className={`h-4 w-4 ${ranking.position === 1 ? 'text-yellow-600' : ranking.position === 2 ? 'text-gray-600' : ranking.position === 3 ? 'text-amber-600' : 'text-blue-600'} dark:opacity-80`} />
        </div>
      </CardHeader>
      <CardContent>
        <div className={`text-2xl font-bold bg-gradient-to-r ${getRankGradient(ranking.position)} bg-clip-text text-transparent animate-scale-in`}>
          Platz {ranking.position}
        </div>
      </CardContent>
    </Card>
  );
}