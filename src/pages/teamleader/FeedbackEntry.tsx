import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Plus, Trash2 } from 'lucide-react';

interface Agent {
  id: string;
  name: string;
  email: string;
}

interface Project {
  id: string;
  name: string;
}

interface FeedbackCategory {
  id?: string;
  name: string;
  score: 0 | 5 | 10;
  weight: number;
  example: string;
  feedback_positive: string;
  feedback_negative: string;
  feedback_focus: string;
}

const defaultCategories: FeedbackCategory[] = [
  { 
    name: 'Kundenorientierung & Freundlichkeit', 
    score: 5, 
    weight: 20,
    example: 'Begrüßung und Verabschiedung freundlich & professionell, empathisches Eingehen auf Kundenbedürfnisse.',
    feedback_positive: '',
    feedback_negative: '',
    feedback_focus: ''
  },
  { 
    name: 'Fach- & Produktwissen', 
    score: 5, 
    weight: 20,
    example: 'Agent kann Rückfragen zum Produkt sicher beantworten und verweist nicht unnötig an Kollegen oder Vorgesetzte.',
    feedback_positive: '',
    feedback_negative: '',
    feedback_focus: ''
  },
  { 
    name: 'Gesprächssteuerung & Effizienz', 
    score: 5, 
    weight: 20,
    example: 'Das Gespräch bleibt zielgerichtet, unnötige Wiederholungen werden vermieden, Anliegen wird in angemessener Zeit gelöst.',
    feedback_positive: '',
    feedback_negative: '',
    feedback_focus: ''
  },
  { 
    name: 'Prozess- & Systemnutzung', 
    score: 5, 
    weight: 20,
    example: 'Daten werden vollständig und korrekt ins System eingetragen, Datenschutzrichtlinien werden eingehalten.',
    feedback_positive: '',
    feedback_negative: '',
    feedback_focus: ''
  },
  { 
    name: 'Verkaufs- & Zielorientierung', 
    score: 5, 
    weight: 20,
    example: 'Agent nutzt Cross- oder Upselling-Möglichkeiten, verfolgt aktiv die vorgegebenen KPIs (z. B. Sales-Quote).',
    feedback_positive: '',
    feedback_negative: '',
    feedback_focus: ''
  },
];

export default function FeedbackEntry() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [selectedAgent, setSelectedAgent] = useState<string>('');
  const [categories, setCategories] = useState<FeedbackCategory[]>(defaultCategories);
  const [smartGoalSpecific, setSmartGoalSpecific] = useState('');
  const [smartGoalMeasurable, setSmartGoalMeasurable] = useState('');
  const [smartGoalAchievable, setSmartGoalAchievable] = useState('');
  const [smartGoalRelevant, setSmartGoalRelevant] = useState('');
  const [smartGoalTimeBound, setSmartGoalTimeBound] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryExample, setNewCategoryExample] = useState('');

  useEffect(() => {
    fetchProjects();
    fetchAgents();
  }, []);

  useEffect(() => {
    if (selectedProject) {
      fetchProjectCategories(selectedProject);
    }
  }, [selectedProject]);

  const fetchProjects = async () => {
    try {
      const { data, error } = await supabase
        .from('project_teamleaders')
        .select('project_id, projects(id, name)')
        .eq('teamleader_id', profile?.id);
      
      if (error) throw error;
      
      const projectList = (data || []).map((item: any) => ({
        id: item.projects.id,
        name: item.projects.name
      }));
      
      setProjects(projectList);
      if (projectList.length > 0) {
        setSelectedProject(projectList[0].id);
      }
    } catch (error) {
      console.error('Error fetching projects:', error);
      toast({
        title: 'Fehler',
        description: 'Projekte konnten nicht geladen werden.',
        variant: 'destructive',
      });
    }
  };

  const fetchAgents = async () => {
    try {
      const { data, error } = await supabase.rpc('get_agents_for_teamleader');
      if (error) throw error;
      
      const transformedAgents = (data || []).map((agent: any) => ({
        id: agent.agent_id,
        name: agent.agent_name,
        email: agent.agent_email
      }));
      
      setAgents(transformedAgents);
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast({
        title: 'Fehler',
        description: 'Agenten konnten nicht geladen werden.',
        variant: 'destructive',
      });
    }
  };

  const fetchProjectCategories = async (projectId: string) => {
    try {
      const { data, error } = await supabase
        .from('feedback_categories')
        .select('*')
        .eq('project_id', projectId)
        .order('display_order');
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        const loadedCategories = data.map(cat => ({
          id: cat.id,
          name: cat.name,
          example: cat.example || '',
          weight: Number(cat.weight),
          score: 5 as 0 | 5 | 10,
          feedback_positive: '',
          feedback_negative: '',
          feedback_focus: ''
        }));
        setCategories(loadedCategories);
      } else {
        setCategories(defaultCategories);
      }
    } catch (error) {
      console.error('Error fetching categories:', error);
      setCategories(defaultCategories);
    }
  };

  const addCategory = async () => {
    if (!newCategoryName.trim() || !selectedProject) {
      toast({
        title: 'Fehler',
        description: 'Bitte Namen für die Kategorie eingeben.',
        variant: 'destructive',
      });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('feedback_categories')
        .insert({
          project_id: selectedProject,
          name: newCategoryName,
          example: newCategoryExample,
          weight: 10,
          display_order: categories.length,
          created_by: profile?.id
        })
        .select()
        .single();

      if (error) throw error;

      const newCategory: FeedbackCategory = {
        id: data.id,
        name: data.name,
        example: data.example || '',
        weight: Number(data.weight),
        score: 5 as 0 | 5 | 10,
        feedback_positive: '',
        feedback_negative: '',
        feedback_focus: ''
      };

      setCategories([...categories, newCategory]);
      setNewCategoryName('');
      setNewCategoryExample('');

      toast({
        title: 'Erfolg',
        description: 'Kategorie wurde hinzugefügt und für zukünftige Verwendung gespeichert.',
      });
    } catch (error) {
      console.error('Error adding category:', error);
      toast({
        title: 'Fehler',
        description: 'Kategorie konnte nicht hinzugefügt werden.',
        variant: 'destructive',
      });
    }
  };

  const removeCategory = async (index: number) => {
    const category = categories[index];
    
    if (category.id) {
      try {
        const { error } = await supabase
          .from('feedback_categories')
          .delete()
          .eq('id', category.id);

        if (error) throw error;
      } catch (error) {
        console.error('Error removing category:', error);
        toast({
          title: 'Fehler',
          description: 'Kategorie konnte nicht gelöscht werden.',
          variant: 'destructive',
        });
        return;
      }
    }

    const newCategories = categories.filter((_, i) => i !== index);
    setCategories(newCategories);

    toast({
      title: 'Erfolg',
      description: 'Kategorie wurde entfernt.',
    });
  };

  const updateCategoryName = async (index: number, name: string) => {
    const newCategories = [...categories];
    newCategories[index].name = name;
    setCategories(newCategories);

    const category = categories[index];
    if (category.id) {
      await supabase
        .from('feedback_categories')
        .update({ name })
        .eq('id', category.id);
    }
  };

  const updateCategoryExample = async (index: number, example: string) => {
    const newCategories = [...categories];
    newCategories[index].example = example;
    setCategories(newCategories);

    const category = categories[index];
    if (category.id) {
      await supabase
        .from('feedback_categories')
        .update({ example })
        .eq('id', category.id);
    }
  };

  const updateCategoryScore = (index: number, score: 0 | 5 | 10) => {
    const newCategories = [...categories];
    newCategories[index].score = score;
    setCategories(newCategories);
  };

  const updateCategoryFeedback = (index: number, field: 'feedback_positive' | 'feedback_negative' | 'feedback_focus', value: string) => {
    const newCategories = [...categories];
    newCategories[index][field] = value;
    setCategories(newCategories);
  };

  const updateCategoryWeight = async (index: number, weight: number) => {
    const newCategories = [...categories];
    newCategories[index].weight = weight;
    setCategories(newCategories);

    const category = categories[index];
    if (category.id) {
      await supabase
        .from('feedback_categories')
        .update({ weight })
        .eq('id', category.id);
    }
  };

  const calculateTotalScore = () => {
    const totalWeight = categories.reduce((sum, cat) => sum + cat.weight, 0);
    if (totalWeight === 0) return 0;
    
    // Scores sind 0, 5, 10 (max 10) - normalisieren auf 0-100%
    const weightedSum = categories.reduce((sum, cat) => sum + ((cat.score / 10) * 100 * cat.weight), 0);
    return Math.round(weightedSum / totalWeight);
  };

  const getTotalWeight = () => {
    return categories.reduce((sum, cat) => sum + cat.weight, 0);
  };

  const handleSubmit = async () => {
    if (!selectedAgent) {
      toast({
        title: 'Fehler',
        description: 'Bitte wählen Sie einen Agenten aus.',
        variant: 'destructive',
      });
      return;
    }

    if (getTotalWeight() !== 100) {
      toast({
        title: 'Fehler',
        description: 'Die Gewichtungen müssen insgesamt 100% ergeben.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const totalScore = calculateTotalScore();
      
      const smartGoals = {
        specific: smartGoalSpecific,
        measurable: smartGoalMeasurable,
        achievable: smartGoalAchievable,
        relevant: smartGoalRelevant,
        timeBound: smartGoalTimeBound
      };

      const { error: feedbackError } = await supabase
        .from('feedback')
        .insert({
          agent_id: selectedAgent,
          teamleader_id: profile?.id,
          categories: categories as any,
          total_score: totalScore,
          strengths: JSON.stringify(smartGoals),
          improvement: '',
          next_steps: '',
        });

      if (feedbackError) throw feedbackError;

      await supabase.rpc('create_notification', {
        p_agent_id: selectedAgent,
        p_type: 'feedback_received',
        p_title: 'Neues Feedback erhalten',
        p_message: 'Du hast neues Feedback von deinem Teamleiter erhalten.',
        p_created_by_name: profile?.name || 'Teamleiter',
        p_created_by_role: 'TEAMLEADER'
      });

      toast({
        title: 'Erfolg',
        description: 'Feedback wurde erfolgreich übermittelt.',
      });

      setSelectedAgent('');
      setSmartGoalSpecific('');
      setSmartGoalMeasurable('');
      setSmartGoalAchievable('');
      setSmartGoalRelevant('');
      setSmartGoalTimeBound('');
      
      // Reset scores and feedback but keep categories
      const resetCategories = categories.map(cat => ({ 
        ...cat, 
        score: 5 as 0 | 5 | 10,
        feedback_positive: '',
        feedback_negative: '',
        feedback_focus: ''
      }));
      setCategories(resetCategories);
    } catch (error) {
      console.error('Error submitting feedback:', error);
      toast({
        title: 'Fehler',
        description: 'Feedback konnte nicht übermittelt werden.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalScore = calculateTotalScore();
  const totalWeight = getTotalWeight();

  return (
    <DashboardLayout>
      <PageContainer>
        <PageHeader
          title="Feedback eingeben"
          description="Qualitätsfeedback für Ihre Agenten erstellen"
        />

        <div className="grid gap-6">
          {/* Project and Agent Selection */}
          <Card>
            <CardHeader>
              <CardTitle>Projekt & Agent auswählen</CardTitle>
              <CardDescription>
                Wählen Sie das Projekt und den Agenten aus.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="project">Projekt</Label>
                  <Select value={selectedProject} onValueChange={setSelectedProject}>
                    <SelectTrigger>
                      <SelectValue placeholder="Projekt auswählen..." />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="agent">Agent</Label>
                  <Select value={selectedAgent} onValueChange={setSelectedAgent}>
                    <SelectTrigger>
                      <SelectValue placeholder="Agent auswählen..." />
                    </SelectTrigger>
                    <SelectContent>
                      {agents.map((agent) => (
                        <SelectItem key={agent.id} value={agent.id}>
                          {agent.name} ({agent.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Score Display */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Gesamtbewertung
                <span className={`text-2xl font-bold ${totalScore >= 80 ? 'text-green-600' : totalScore >= 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                  {totalScore}/100
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Progress value={totalScore} className="h-3" />
              <div className="mt-2 text-sm text-muted-foreground">
                Gewichtung gesamt: {totalWeight}% {totalWeight !== 100 && '⚠️ Muss 100% sein'}
              </div>
            </CardContent>
          </Card>

          {/* Categories */}
          <Card>
            <CardHeader>
              <CardTitle>Bewertungskategorien</CardTitle>
              <CardDescription>
                Verwalten Sie die Kriterien und bewerten Sie jeden Punkt (0 = nicht umgesetzt, 5 = teilweise, 10 = vollständig).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {/* Add new category */}
                <div className="border-2 border-dashed rounded-lg p-4 space-y-4">
                  <h4 className="font-medium">Neue Kategorie hinzufügen</h4>
                  <div className="grid gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="new-category-name">Name der Kategorie</Label>
                      <Input
                        id="new-category-name"
                        placeholder="z.B. Kundenorientierung"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-category-example">Beschreibung / Beispiel</Label>
                      <Textarea
                        id="new-category-example"
                        placeholder="z.B. Freundliches und professionelles Auftreten am Telefon"
                        value={newCategoryExample}
                        onChange={(e) => setNewCategoryExample(e.target.value)}
                        rows={2}
                      />
                    </div>
                    <Button onClick={addCategory} variant="outline" className="w-full">
                      <Plus className="mr-2 h-4 w-4" />
                      Kategorie hinzufügen & speichern
                    </Button>
                  </div>
                </div>

                {/* Existing categories */}
                {categories.map((category, index) => (
                  <div key={index} className="border rounded-lg p-6 space-y-4 bg-card/50">
                    <div className="flex justify-between items-start gap-4">
                      <div className="flex-1 space-y-2">
                        <Label htmlFor={`name-${index}`}>Kriterium / Überschrift</Label>
                        <Input
                          id={`name-${index}`}
                          value={category.name}
                          onChange={(e) => updateCategoryName(index, e.target.value)}
                          placeholder="z.B. Kundenorientierung"
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => removeCategory(index)}
                        className="mt-6 text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor={`example-${index}`}>Beschreibung / Beispiele (wird dem Agenten angezeigt)</Label>
                      <Textarea
                        id={`example-${index}`}
                        value={category.example}
                        onChange={(e) => updateCategoryExample(index, e.target.value)}
                        rows={2}
                        placeholder="z.B. Freundliches Auftreten, professionelle Begrüßung, empathisches Zuhören..."
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor={`score-${index}`}>Bewertung</Label>
                        <Select 
                          value={category.score.toString()} 
                          onValueChange={(val) => updateCategoryScore(index, parseInt(val) as 0 | 5 | 10)}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">0 - Nicht umgesetzt</SelectItem>
                            <SelectItem value="5">5 - Teilweise umgesetzt</SelectItem>
                            <SelectItem value="10">10 - Vollständig umgesetzt</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`weight-${index}`}>Gewichtung (%)</Label>
                        <Input
                          id={`weight-${index}`}
                          type="number"
                          min="0"
                          max="100"
                          value={category.weight}
                          onChange={(e) => updateCategoryWeight(index, parseInt(e.target.value) || 0)}
                        />
                      </div>
                    </div>

                    <div className="space-y-4 pt-4 border-t">
                      <h5 className="font-medium text-sm">Individuelles Feedback für diesen Punkt</h5>
                      
                      <div className="space-y-2">
                        <Label htmlFor={`positive-${index}`} className="text-green-700 dark:text-green-400">
                          Das war gut
                        </Label>
                        <Textarea
                          id={`positive-${index}`}
                          value={category.feedback_positive}
                          onChange={(e) => updateCategoryFeedback(index, 'feedback_positive', e.target.value)}
                          rows={2}
                          placeholder="Was hat der Agent bei diesem Kriterium gut gemacht?"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor={`negative-${index}`} className="text-red-700 dark:text-red-400">
                          Das war nicht gut
                        </Label>
                        <Textarea
                          id={`negative-${index}`}
                          value={category.feedback_negative}
                          onChange={(e) => updateCategoryFeedback(index, 'feedback_negative', e.target.value)}
                          rows={2}
                          placeholder="Was sollte der Agent bei diesem Kriterium verbessern?"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor={`focus-${index}`} className="text-blue-700 dark:text-blue-400">
                          Worauf achten
                        </Label>
                        <Textarea
                          id={`focus-${index}`}
                          value={category.feedback_focus}
                          onChange={(e) => updateCategoryFeedback(index, 'feedback_focus', e.target.value)}
                          rows={2}
                          placeholder="Worauf soll der Agent in Zukunft besonders achten?"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* SMART Goals */}
          <Card>
            <CardHeader>
              <CardTitle>SMART Zielvereinbarung</CardTitle>
              <CardDescription>
                Definieren Sie gemeinsam mit dem Agenten SMART-Ziele (Specific, Measurable, Achievable, Relevant, Time-bound)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="smart-specific">Specific - Spezifisch</Label>
                  <Textarea
                    id="smart-specific"
                    placeholder="Was genau soll erreicht werden? Beschreiben Sie das Ziel konkret und präzise."
                    value={smartGoalSpecific}
                    onChange={(e) => setSmartGoalSpecific(e.target.value)}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smart-measurable">Measurable - Messbar</Label>
                  <Textarea
                    id="smart-measurable"
                    placeholder="Woran wird der Erfolg gemessen? Welche Kennzahlen oder Kriterien werden genutzt?"
                    value={smartGoalMeasurable}
                    onChange={(e) => setSmartGoalMeasurable(e.target.value)}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smart-achievable">Achievable - Erreichbar</Label>
                  <Textarea
                    id="smart-achievable"
                    placeholder="Ist das Ziel realistisch und mit den vorhandenen Ressourcen erreichbar?"
                    value={smartGoalAchievable}
                    onChange={(e) => setSmartGoalAchievable(e.target.value)}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smart-relevant">Relevant - Relevant</Label>
                  <Textarea
                    id="smart-relevant"
                    placeholder="Warum ist dieses Ziel wichtig? Wie trägt es zu den übergeordneten Zielen bei?"
                    value={smartGoalRelevant}
                    onChange={(e) => setSmartGoalRelevant(e.target.value)}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smart-timebound">Time-bound - Terminiert</Label>
                  <Textarea
                    id="smart-timebound"
                    placeholder="Bis wann soll das Ziel erreicht werden? Definieren Sie einen klaren Zeitrahmen."
                    value={smartGoalTimeBound}
                    onChange={(e) => setSmartGoalTimeBound(e.target.value)}
                    rows={2}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Submit */}
          <Card>
            <CardContent className="pt-6">
              <Button 
                onClick={handleSubmit} 
                disabled={!selectedAgent || totalWeight !== 100 || isSubmitting}
                className="w-full"
                size="lg"
              >
                {isSubmitting ? 'Wird übermittelt...' : 'Feedback übermitteln'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </PageContainer>
    </DashboardLayout>
  );
}
