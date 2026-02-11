import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { AgentPageHeader } from '@/components/layout/AgentPageHeader';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { 
  Archive, 
  ArchiveRestore, 
  MessageSquare, 
  ChevronDown,
  ChevronRight,
  User,
  Target,
  CheckCircle2,
  AlertCircle,
  Circle
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Progress } from '@/components/ui/progress';

interface FeedbackEntry {
  id: string;
  total_score: number;
  categories: Array<{
    name: string;
    score: 0 | 5 | 10;
    weight: number;
    example?: string;
    feedback_positive?: string;
    feedback_negative?: string;
    feedback_focus?: string;
  }>;
  strengths: string;
  improvement: string;
  next_steps: string;
  created_at: string;
  archived: boolean;
  teamleader: {
    name: string;
  };
}

export default function FeedbackView() {
  const { profile } = useAuth();
  const [feedbacks, setFeedbacks] = useState<FeedbackEntry[]>([]);
  const [archivedFeedbacks, setArchivedFeedbacks] = useState<FeedbackEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  const { toast } = useToast();

  useEffect(() => {
    fetchAllFeedbacks();
  }, [profile]);

  const toggleCardExpansion = (id: string) => {
    setExpandedCards(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const fetchAllFeedbacks = async () => {
    if (!profile?.id) return;
    setLoading(true);
    try {
      const { data: feedbackData, error } = await supabase
        .from('feedback')
        .select(`
          id,
          total_score,
          categories,
          strengths,
          improvement,
          next_steps,
          created_at,
          teamleader_id,
          archived
        `)
        .eq('agent_id', profile?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Alle Teamleiter-IDs sammeln und in einem Query laden
      const teamleaderIds = [...new Set((feedbackData || []).map(f => f.teamleader_id))];
      const { data: teamleaderUsers } = await supabase
        .from('users')
        .select('id, name')
        .in('id', teamleaderIds);

      const teamleaderMap = new Map((teamleaderUsers || []).map(u => [u.id, u.name]));

      const feedbackWithDetails = (feedbackData || []).map((feedback) => ({
        ...feedback,
        categories: feedback.categories as FeedbackEntry['categories'],
        teamleader: {
          name: teamleaderMap.get(feedback.teamleader_id) || 'Teamleiter'
        }
      }));

      setFeedbacks(feedbackWithDetails.filter(f => !f.archived));
      setArchivedFeedbacks(feedbackWithDetails.filter(f => f.archived));
      
      if (feedbackWithDetails.length > 0 && !feedbackWithDetails[0].archived) {
        setExpandedCards(new Set([feedbackWithDetails[0].id]));
      }
    } catch (error) {
      console.error('Error fetching feedback:', error);
    } finally {
      setLoading(false);
    }
  };

  const archiveFeedback = async (feedbackId: string) => {
    try {
      const { error } = await supabase
        .from('feedback')
        .update({ archived: true })
        .eq('id', feedbackId);

      if (error) throw error;

      toast({
        title: "Feedback archiviert",
        description: "Das Feedback wurde ins Archiv verschoben.",
      });

      fetchAllFeedbacks();
    } catch (error) {
      console.error('Error archiving feedback:', error);
      toast({
        title: "Fehler",
        description: "Das Feedback konnte nicht archiviert werden.",
        variant: "destructive",
      });
    }
  };

  const restoreFeedback = async (feedbackId: string) => {
    try {
      const { error } = await supabase
        .from('feedback')
        .update({ archived: false })
        .eq('id', feedbackId);

      if (error) throw error;

      toast({
        title: "Wiederhergestellt",
        description: "Das Feedback wurde wiederhergestellt.",
      });

      fetchAllFeedbacks();
    } catch (error) {
      console.error('Error restoring feedback:', error);
      toast({
        title: "Fehler",
        description: "Das Feedback konnte nicht wiederhergestellt werden.",
        variant: "destructive",
      });
    }
  };

  const getScoreInfo = (score: 0 | 5 | 10) => {
    if (score === 10) return { label: 'Umgesetzt', icon: CheckCircle2, className: 'text-emerald-600 dark:text-emerald-400' };
    if (score === 5) return { label: 'Teilweise', icon: AlertCircle, className: 'text-amber-600 dark:text-amber-400' };
    return { label: 'Offen', icon: Circle, className: 'text-muted-foreground' };
  };

  const getScoreBadgeVariant = (score: number): "default" | "secondary" | "outline" => {
    if (score >= 80) return "default";
    if (score >= 50) return "secondary";
    return "outline";
  };

  const renderFeedbackCard = (feedback: FeedbackEntry, isArchived: boolean) => {
    const isExpanded = expandedCards.has(feedback.id);
    const scoreVariant = getScoreBadgeVariant(feedback.total_score);
    
    return (
      <Card key={feedback.id} className={`transition-all ${isArchived ? 'opacity-60' : ''}`}>
        <Collapsible open={isExpanded} onOpenChange={() => toggleCardExpansion(feedback.id)}>
          <CollapsibleTrigger asChild>
            <CardHeader className="cursor-pointer hover:bg-muted/40 transition-colors py-4 px-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                  <div>
                    <div className="font-medium">
                      {format(new Date(feedback.created_at), 'dd. MMMM yyyy', { locale: de })}
                    </div>
                    <div className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                      <User className="h-3 w-3" />
                      {feedback.teamleader?.name}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <Badge variant={scoreVariant} className="text-sm px-3 py-1">
                    {feedback.total_score} Punkte
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      isArchived ? restoreFeedback(feedback.id) : archiveFeedback(feedback.id);
                    }}
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  >
                    {isArchived ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </CardHeader>
          </CollapsibleTrigger>

          <CollapsibleContent>
            <CardContent className="pt-0 pb-5 px-5 space-y-5">
              {/* Gesamt-Fortschritt */}
              <div className="pt-2">
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-muted-foreground">Gesamtbewertung</span>
                  <span className="font-medium">{feedback.total_score}/100</span>
                </div>
                <Progress value={feedback.total_score} className="h-2" />
              </div>

              {/* Kategorien */}
              <div className="border-t pt-4">
                <div className="text-sm font-medium mb-3">Bewertungskriterien</div>
                <div className="space-y-3">
                  {feedback.categories.map((category, index) => {
                    const scoreInfo = getScoreInfo(category.score);
                    const ScoreIcon = scoreInfo.icon;
                    
                    return (
                      <div key={index} className="border rounded-lg p-4 bg-muted/20">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex items-center gap-2">
                            <ScoreIcon className={`h-4 w-4 shrink-0 ${scoreInfo.className}`} />
                            <span className="font-medium text-sm">{category.name}</span>
                          </div>
                          <span className={`text-xs font-medium ${scoreInfo.className}`}>
                            {scoreInfo.label}
                          </span>
                        </div>
                        
                        {category.example && (
                          <div className="text-xs text-muted-foreground mb-2 pl-6 border-l-2 border-primary/20 py-1">
                            <span className="font-medium text-foreground/70">Beispiel: </span>
                            {category.example}
                          </div>
                        )}

                        {(category.feedback_positive || category.feedback_negative || category.feedback_focus) && (
                          <div className="space-y-2 pl-6 pt-2 border-t border-border/50">
                            {category.feedback_positive && (
                              <div className="text-sm">
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">+ </span>
                                <span className="text-muted-foreground">{category.feedback_positive}</span>
                              </div>
                            )}
                            {category.feedback_negative && (
                              <div className="text-sm">
                                <span className="text-amber-600 dark:text-amber-400 font-medium">- </span>
                                <span className="text-muted-foreground">{category.feedback_negative}</span>
                              </div>
                            )}
                            {category.feedback_focus && (
                              <div className="text-sm">
                                <span className="text-primary font-medium">Fokus: </span>
                                <span className="text-muted-foreground">{category.feedback_focus}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SMART Ziele */}
              {feedback.strengths && (() => {
                try {
                  const smartGoals = JSON.parse(feedback.strengths);
                  const goals = [
                    { key: 'specific', label: 'Spezifisch' },
                    { key: 'measurable', label: 'Messbar' },
                    { key: 'achievable', label: 'Erreichbar' },
                    { key: 'relevant', label: 'Relevant' },
                    { key: 'timeBound', label: 'Terminiert' }
                  ].filter(g => smartGoals[g.key]);
                  
                  if (goals.length === 0) return null;
                  
                  return (
                    <div className="border-t pt-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Target className="h-4 w-4 text-primary" />
                        <span className="text-sm font-medium">SMART Ziele</span>
                      </div>
                      <div className="space-y-2 pl-6">
                        {goals.map(goal => (
                          <div key={goal.key} className="text-sm">
                            <span className="font-medium text-foreground">{goal.label}: </span>
                            <span className="text-muted-foreground">{smartGoals[goal.key]}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                } catch {
                  return null;
                }
              })()}
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>
    );
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          title="Feedback"
          subtitle="Qualitätsbewertungen von deinem Teamleiter"
          icon={MessageSquare}
        />

        <Tabs defaultValue="active" className="w-full">
          <TabsList>
            <TabsTrigger value="active" className="gap-2">
              Aktiv
              <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">
                {feedbacks.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="archived" className="gap-2">
              Archiv
              <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">
                {archivedFeedbacks.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="active" className="mt-4">
            {feedbacks.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-12 text-center">
                  <MessageSquare className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
                  <p className="text-muted-foreground">Noch kein Feedback erhalten</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {feedbacks.map((feedback) => renderFeedbackCard(feedback, false))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="archived" className="mt-4">
            {archivedFeedbacks.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-12 text-center">
                  <Archive className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
                  <p className="text-muted-foreground">Keine archivierten Feedbacks</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {archivedFeedbacks.map((feedback) => renderFeedbackCard(feedback, true))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
