import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  BarChart3, 
  Users, 
  Calendar, 
  TrendingUp, 
  Shield, 
  Briefcase,
  ArrowRight,
  CheckCircle
} from "lucide-react";

const Index = () => {
  const features = [
    {
      icon: <Users className="h-6 w-6" />,
      title: "Rollenbasierte Zugriffe",
      description: "Separate Dashboards für Agenten, Teamleiter und HR"
    },
    {
      icon: <BarChart3 className="h-6 w-6" />,
      title: "Verkaufsstatistiken",
      description: "Echtzeit-Tracking von Anrufen, Verkäufen und Quoten"
    },
    {
      icon: <Calendar className="h-6 w-6" />,
      title: "Wochenplan-Management",
      description: "Excel-Upload und individuelle Planübersicht"
    },
    {
      icon: <Briefcase className="h-6 w-6" />,
      title: "Urlaubsverwaltung",
      description: "Anträge stellen, verwalten und genehmigen"
    },
    {
      icon: <TrendingUp className="h-6 w-6" />,
      title: "Performance-Analytics",
      description: "Ampelsystem für Verkaufsquoten und Zielanalyse"
    },
    {
      icon: <Shield className="h-6 w-6" />,
      title: "Sichere Authentifizierung",
      description: "Rollenbasierte Sicherheit und Datenschutz"
    }
  ];

  const roles = [
    {
      name: "Agenten",
      description: "Eigene Verkaufsdaten, Wochenplan und Urlaubsübersicht",
      color: "bg-primary/10 text-primary border-primary/20"
    },
    {
      name: "Teamleiter", 
      description: "Team-Management, Verkaufseingabe und Performance-Übersicht",
      color: "bg-secondary/10 text-secondary border-secondary/20"
    },
    {
      name: "HR",
      description: "Teamleiter-Verwaltung und Urlaubsgenehmigungen",
      color: "bg-accent/10 text-accent border-accent/20"
    }
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-primary rounded-lg flex items-center justify-center">
              <BarChart3 className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl bg-gradient-primary bg-clip-text text-transparent">
                <span className="font-light">FLINE.</span><span className="font-bold">Cloud</span>
              </h1>
              <p className="text-xs text-muted-foreground">Sales Management Portal</p>
            </div>
          </div>
          <Link to="/dashboard">
            <Button className="bg-gradient-primary hover:opacity-90">
              Zum Dashboard
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto text-center space-y-8">
          <div className="space-y-4">
            <h1 className="text-4xl md:text-6xl font-bold">
              Moderne{" "}
              <span className="bg-gradient-primary bg-clip-text text-transparent">
                Vertriebsmanagement
              </span>
              {" "}Lösung
            </h1>
            <p className="text-xl text-muted-foreground max-w-3xl mx-auto">
              Umfassende SaaS-Plattform für Verkaufsteams mit rollenbasierten Dashboards, 
              Echtzeit-Analytics und intelligenter Urlaubsverwaltung
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/auth">
              <Button size="lg" className="bg-gradient-primary hover:opacity-90 text-lg px-8">
                Live Demo starten
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
            <Button size="lg" variant="outline" className="text-lg px-8">
              Mehr erfahren
            </Button>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-16 px-4 bg-muted/30">
        <div className="container mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Funktionen im Überblick</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Alles was Ihr Vertriebsteam braucht - von der Leistungsmessung bis zur Urlaubsplanung
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <Card key={index} className="border-border hover:shadow-lg transition-all duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{feature.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Roles Section */}
      <section className="py-16 px-4">
        <div className="container mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Für jeden Benutzertyp</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Maßgeschneiderte Benutzeroberflächen und Funktionen für verschiedene Rollen
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {roles.map((role, index) => (
              <Card key={index} className="text-center border-border">
                <CardHeader>
                  <Badge className={`mx-auto mb-2 ${role.color}`} variant="outline">
                    {role.name}
                  </Badge>
                  <CardTitle className="text-xl">{role.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-base">
                    {role.description}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4 bg-gradient-primary">
        <div className="container mx-auto text-center space-y-8">
          <div className="space-y-4">
            <h2 className="text-3xl md:text-4xl font-bold text-white">
              Bereit für besseres Vertriebsmanagement?
            </h2>
            <p className="text-white/80 text-lg max-w-2xl mx-auto">
              Starten Sie noch heute mit unserer umfassenden Sales-Management-Lösung
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/auth">
              <Button size="lg" variant="secondary" className="text-lg px-8">
                <CheckCircle className="mr-2 h-5 w-5" />
                Jetzt Demo testen
              </Button>
            </Link>
          </div>
          
          <p className="text-white/60 text-sm">
            💡 Hinweis: Für vollständige Backend-Funktionalität muss Supabase verbunden werden
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-8 px-4">
        <div className="container mx-auto text-center">
          <div className="flex items-center justify-center space-x-3 mb-4">
            <div className="w-8 h-8 bg-gradient-primary rounded-lg flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg bg-gradient-primary bg-clip-text text-transparent">
              <span className="font-light">FLINE.</span><span className="font-bold">Cloud</span>
            </span>
          </div>
          <p className="text-muted-foreground">
            Moderne Vertriebsmanagement-Lösung für erfolgreiche Teams
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
