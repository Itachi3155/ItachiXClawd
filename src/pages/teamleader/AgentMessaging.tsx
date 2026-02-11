import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, Send, Users, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { AgentPageHeader } from "@/components/layout/AgentPageHeader";

interface TeamAgent {
  id: string;
  name: string;
  email: string;
}

const messageTemplates = [
  {
    title: "Lohn-Information",
    template: "Dein Lohn für den Monat [MONAT] beträgt [BETRAG] Euro."
  },
  {
    title: "Urlaubsbestätigung",
    template: "Dein Urlaub vom [DATUM_VON] bis [DATUM_BIS] wurde genehmigt."
  },
  {
    title: "Schulung",
    template: "Am [DATUM] findet eine Schulung zum Thema [THEMA] statt. Bitte pünktlich erscheinen."
  },
  {
    title: "Leistungslob",
    template: "Hervorragende Leistung im letzten Monat! Deine NCR von [NCR]% ist beeindruckend."
  },
  {
    title: "Erinnerung Dienstplan",
    template: "Bitte überprüfe deinen Dienstplan für die kommende Woche und melde dich bei Unklarheiten."
  },
  {
    title: "Team-Meeting",
    template: "Team-Meeting am [DATUM] um [UHRZEIT] Uhr. Thema: [THEMA]. Anwesenheit erforderlich."
  }
];

export default function AgentMessaging() {
  const { user, profile } = useAuth();
  const [agents, setAgents] = useState<TeamAgent[]>([]);
  const [selectedAgents, setSelectedAgents] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTeamAgents();
  }, [user]);

  const fetchTeamAgents = async () => {
    try {
      setLoading(true);
      
      const { data, error } = await supabase.rpc('get_agents_for_teamleader');

      if (error) throw error;

      const agentsList = (data || []).map(agent => ({
        id: agent.agent_id,
        name: agent.agent_name,
        email: agent.agent_email
      }));

      setAgents(agentsList);
    } catch (error) {
      console.error('Error fetching team agents:', error);
      toast({
        title: "Fehler",
        description: "Team-Mitglieder konnten nicht geladen werden",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleAgent = (agentId: string) => {
    const newSelected = new Set(selectedAgents);
    if (newSelected.has(agentId)) {
      newSelected.delete(agentId);
    } else {
      newSelected.add(agentId);
    }
    setSelectedAgents(newSelected);
  };

  const selectAll = () => {
    setSelectedAgents(new Set(agents.map(a => a.id)));
  };

  const deselectAll = () => {
    setSelectedAgents(new Set());
  };

  const useTemplate = (template: string) => {
    setMessage(template);
  };

  const sendMessages = async () => {
    if (selectedAgents.size === 0) {
      toast({
        title: "Keine Empfänger",
        description: "Bitte wähle mindestens einen Agenten aus",
        variant: "destructive"
      });
      return;
    }

    if (!message.trim()) {
      toast({
        title: "Keine Nachricht",
        description: "Bitte gib eine Nachricht ein",
        variant: "destructive"
      });
      return;
    }

    try {
      setSending(true);

      const recipientAgents = Array.from(selectedAgents);
      
      // Send notification to each selected agent
      for (const agentId of recipientAgents) {
        await supabase.rpc('create_notification', {
          p_agent_id: agentId,
          p_type: 'message_from_teamleader',
          p_title: 'Neue Nachricht vom Teamleiter',
          p_message: message,
          p_created_by_name: profile?.name || 'Teamleiter',
          p_created_by_role: 'TEAMLEADER'
        });
      }

      toast({
        title: "Erfolgreich gesendet",
        description: `Nachricht wurde an ${recipientAgents.length} Agent(en) gesendet`,
      });

      // Reset form
      setMessage("");
      setSelectedAgents(new Set());
      
    } catch (error) {
      console.error('Error sending messages:', error);
      toast({
        title: "Fehler",
        description: "Nachrichten konnten nicht gesendet werden",
        variant: "destructive"
      });
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <AgentPageHeader
          title="Nachrichten an Agenten"
          subtitle="Sende Nachrichten an deine Team-Mitglieder"
          icon={MessageSquare}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Agent Selection */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Empfänger ({selectedAgents.size})
              </CardTitle>
              <CardDescription>
                Wähle die Agenten aus, die die Nachricht erhalten sollen
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={selectAll}
                  className="flex-1"
                >
                  Alle auswählen
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={deselectAll}
                  className="flex-1"
                >
                  Abwählen
                </Button>
              </div>

              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {agents.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Keine Team-Mitglieder gefunden</p>
                  </div>
                ) : (
                  agents.map(agent => (
                    <div
                      key={agent.id}
                      className="flex items-center space-x-2 p-3 rounded-lg border hover:bg-accent cursor-pointer"
                      onClick={() => toggleAgent(agent.id)}
                    >
                      <Checkbox
                        checked={selectedAgents.has(agent.id)}
                        onCheckedChange={() => toggleAgent(agent.id)}
                      />
                      <div className="flex-1">
                        <div className="font-medium text-sm">{agent.name}</div>
                        <div className="text-xs text-muted-foreground">{agent.email}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Message Composer */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" />
                Nachricht verfassen
              </CardTitle>
              <CardDescription>
                Schreibe deine Nachricht oder wähle eine Vorlage
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Message Templates */}
              <div>
                <Label className="mb-2 block">Vorlagen</Label>
                <div className="grid grid-cols-2 gap-2">
                  {messageTemplates.map((template, index) => (
                    <Button
                      key={index}
                      variant="outline"
                      size="sm"
                      onClick={() => useTemplate(template.template)}
                      className="justify-start h-auto py-2 px-3"
                    >
                      <div className="text-left">
                        <div className="font-medium text-xs">{template.title}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {template.template.substring(0, 40)}...
                        </div>
                      </div>
                    </Button>
                  ))}
                </div>
              </div>

              {/* Message Input */}
              <div className="space-y-2">
                <Label htmlFor="message">Nachricht</Label>
                <Textarea
                  id="message"
                  placeholder="Gib deine Nachricht ein..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={8}
                  className="resize-none"
                />
                <p className="text-xs text-muted-foreground">
                  Die Nachricht wird in den Neuigkeiten der ausgewählten Agenten angezeigt
                </p>
              </div>

              {/* Send Button */}
              <div className="flex items-center justify-between pt-4 border-t">
                <div className="text-sm text-muted-foreground">
                  {selectedAgents.size > 0 && (
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      {selectedAgents.size} Empfänger ausgewählt
                    </span>
                  )}
                </div>
                <Button
                  onClick={sendMessages}
                  disabled={sending || selectedAgents.size === 0 || !message.trim()}
                  className="gap-2"
                >
                  <Send className="h-4 w-4" />
                  {sending ? "Sende..." : "Nachricht senden"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
