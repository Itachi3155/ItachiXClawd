import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  Users, 
  Plus, 
  Edit, 
  Trash2,
  UserPlus,
  Search,
  Building,
  ChevronDown,
  ChevronRight,
  Clock,
  MoreVertical,
  UserX,
  Database,
  X,
  Upload
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { BulkUserUpload } from "@/components/hr/BulkUserUpload";
import { cn } from "@/lib/utils";

interface User {
  id: string;
  name: string;
  email: string;
  role: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF';
  auth_user_id: string;
  created_at: string;
  monthly_contract_hours?: number;
  tax_class?: number | null;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  created_by: string;
  created_at: string;
  teamleaders: User[];
  agents: User[];
  wmfs: User[];
}

export default function HRManagement() {
  const { user } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isCreateUserDialogOpen, setIsCreateUserDialogOpen] = useState(false);
  const [isCreateProjectDialogOpen, setIsCreateProjectDialogOpen] = useState(false);
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [isWorkingHoursDialogOpen, setIsWorkingHoursDialogOpen] = useState(false);
  const [isEditUserDialogOpen, setIsEditUserDialogOpen] = useState(false);
  const [isBulkUploadDialogOpen, setIsBulkUploadDialogOpen] = useState(false);
  const [isBulkCreateDialogOpen, setIsBulkCreateDialogOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [assignmentType, setAssignmentType] = useState<'teamleader' | 'agent' | 'wmf'>('agent');
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [bulkUserNames, setBulkUserNames] = useState("");
  const [bulkUserRole, setBulkUserRole] = useState<'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF'>('AGENT');
  const [bulkUserProjectId, setBulkUserProjectId] = useState<string>("");
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [editUser, setEditUser] = useState({
    name: "",
    email: "",
    role: "AGENT" as 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF',
    monthly_contract_hours: 160,
    tax_class: null as number | null
  });
  
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    role: "AGENT" as 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF',
    monthly_contract_hours: 160,
    tax_class: null as number | null
  });
  
  const [newProject, setNewProject] = useState({
    name: "",
    description: ""
  });

  const [workingHours, setWorkingHours] = useState({
    plus_minus_hours: 0,
    remaining_vacation_days: 20
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      console.log('Fetching data...');
      
      // Fetch all users
      const { data: usersData, error: usersError } = await supabase
        .from('users')
        .select('*')
        .order('role', { ascending: true })
        .order('created_at', { ascending: false });

      if (usersError) {
        console.error('Error fetching users:', usersError);
        throw usersError;
      }

      console.log('Fetched users:', usersData?.length, 'users');
      console.log('User IDs:', usersData?.map(u => ({id: u.id, name: u.name})));

      // Fetch projects with their teamleaders and agents
      const { data: projectsData, error: projectsError } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });

      if (projectsError) throw projectsError;

      // For each project, fetch teamleaders and agents
      const projectsWithTeams = await Promise.all(
        (projectsData || []).map(async (project) => {
          // Fetch teamleaders
          const { data: teamleaderData } = await supabase
            .from('project_teamleaders')
            .select(`
              teamleader_id,
              users!project_teamleaders_teamleader_id_fkey(*)
            `)
            .eq('project_id', project.id);

          // Fetch agents
          const { data: agentData } = await supabase
            .from('project_agents')
            .select(`
              agent_id,
              users!project_agents_agent_id_fkey(*)
            `)
            .eq('project_id', project.id);

          // Fetch WMF users
          const { data: wmfData } = await supabase
            .from('project_wmf')
            .select(`
              wmf_id,
              users!project_wmf_wmf_id_fkey(*)
            `)
            .eq('project_id', project.id);

          return {
            ...project,
            teamleaders: teamleaderData?.map(tl => tl.users).filter(Boolean) || [],
            agents: agentData?.map(a => a.users).filter(Boolean) || [],
            wmfs: wmfData?.map(w => w.users).filter(Boolean) || []
          };
        })
      );

      setUsers((usersData || []) as any);
      setProjects(projectsWithTeams as any);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast({
        title: "Fehler",
        description: "Daten konnten nicht geladen werden",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const getCurrentUserId = async () => {
    const { data, error } = await supabase.rpc('get_current_user_id');
    if (error) throw error;
    if (!data) throw new Error('Kein Benutzerprofil gefunden');
    return data as string;
  };

  const generateEmail = async (firstName: string, lastName: string): Promise<string> => {
    const firstTwo = firstName.slice(0, 2).toLowerCase();
    const lastNameLower = lastName.toLowerCase();
    const baseEmail = `${firstTwo}${lastNameLower}@fline.de`;
    
    // Check if email exists
    const { data: existingUsers } = await supabase
      .from('users')
      .select('email')
      .like('email', `${firstTwo}${lastNameLower}%@fline.de`);
    
    if (!existingUsers || existingUsers.length === 0) {
      return baseEmail;
    }
    
    // Find next available number
    const emails = existingUsers.map(u => u.email);
    if (!emails.includes(baseEmail)) {
      return baseEmail;
    }
    
    let counter = 2;
    while (emails.includes(`${firstTwo}${lastNameLower}${counter}@fline.de`)) {
      counter++;
    }
    
    return `${firstTwo}${lastNameLower}${counter}@fline.de`;
  };

  const createUserWithoutLogin = async (email: string, password: string, name: string, role: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF', monthly_contract_hours: number, tax_class: number | null = null) => {
    const { data, error } = await supabase.functions.invoke('create-user-no-login', {
      body: {
        email,
        password,
        name,
        role,
        monthly_contract_hours,
        tax_class
      }
    });

    if (error) throw error;
    if (data.error) throw new Error(data.error);
    return data;
  };

  const handleBulkCreateUsers = async () => {
    try {
      const names = bulkUserNames
        .split('\n')
        .map(n => n.trim())
        .filter(n => n.length > 0);
      
      if (names.length === 0) {
        toast({
          title: "Fehler",
          description: "Bitte geben Sie mindestens einen Namen ein",
          variant: "destructive",
        });
        return;
      }
      
      let successCount = 0;
      let errorCount = 0;
      const errors: string[] = [];
      const createdUserIds: string[] = [];
      
      for (const fullName of names) {
        try {
          const nameParts = fullName.split(' ').filter(p => p.length > 0);
          if (nameParts.length < 2) {
            errors.push(`${fullName}: Vor- und Nachname erforderlich`);
            errorCount++;
            continue;
          }
          
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ');
          const email = await generateEmail(firstName, lastName);
          
          // Create user without auto-login
          const result = await createUserWithoutLogin(email, '123456', fullName, bulkUserRole, 160);
          
          // Store the created user ID for project assignment
          if (result?.user_id) {
            createdUserIds.push(result.user_id);
          }
          
          successCount++;
        } catch (err: any) {
          errors.push(`${fullName}: ${err.message}`);
          errorCount++;
        }
      }
      
      // Assign users to project if a project was selected
      if (bulkUserProjectId && createdUserIds.length > 0 && bulkUserRole !== 'HR') {
        try {
          // Insert based on role type
          if (bulkUserRole === 'AGENT') {
            const agentAssignments = createdUserIds.map(userId => ({
              project_id: bulkUserProjectId,
              agent_id: userId
            }));
            const { error: assignError } = await supabase
              .from('project_agents')
              .insert(agentAssignments);
            if (assignError) {
              console.error('Error assigning agents to project:', assignError);
              toast({
                title: "Hinweis",
                description: "Benutzer erstellt, aber Projektzuweisung fehlgeschlagen",
              });
            }
          } else if (bulkUserRole === 'TEAMLEADER') {
            const tlAssignments = createdUserIds.map(userId => ({
              project_id: bulkUserProjectId,
              teamleader_id: userId
            }));
            const { error: assignError } = await supabase
              .from('project_teamleaders')
              .insert(tlAssignments);
            if (assignError) {
              console.error('Error assigning teamleaders to project:', assignError);
              toast({
                title: "Hinweis",
                description: "Benutzer erstellt, aber Projektzuweisung fehlgeschlagen",
              });
            }
          } else if (bulkUserRole === 'WMF') {
            const wmfAssignments = createdUserIds.map(userId => ({
              project_id: bulkUserProjectId,
              wmf_id: userId
            }));
            const { error: assignError } = await supabase
              .from('project_wmf')
              .insert(wmfAssignments);
            if (assignError) {
              console.error('Error assigning WMF to project:', assignError);
              toast({
                title: "Hinweis",
                description: "Benutzer erstellt, aber Projektzuweisung fehlgeschlagen",
              });
            }
          }
        } catch (assignErr) {
          console.error('Error assigning to project:', assignErr);
        }
      }
      
      if (successCount > 0) {
        const projectInfo = bulkUserProjectId && bulkUserRole !== 'HR' 
          ? ` und Projekt zugewiesen` 
          : '';
        toast({
          title: "Erfolgreich",
          description: `${successCount} Benutzer erstellt${projectInfo}${errorCount > 0 ? `, ${errorCount} Fehler` : ''}`,
        });
      }
      
      if (errors.length > 0) {
        console.error('Fehler beim Erstellen:', errors);
        toast({
          title: "Einige Benutzer konnten nicht erstellt werden",
          description: errors.slice(0, 3).join('\n'),
          variant: "destructive",
        });
      }

      setIsBulkCreateDialogOpen(false);
      setBulkUserNames("");
      setBulkUserProjectId("");
      fetchData();
    } catch (error: any) {
      console.error('Error creating users:', error);
      toast({
        title: "Fehler",
        description: error.message || "Benutzer konnten nicht erstellt werden",
        variant: "destructive",
      });
    }
  };

  const handleCreateUser = async () => {
    try {
      // Create user without auto-login
      await createUserWithoutLogin(
        newUser.email,
        newUser.password,
        newUser.name,
        newUser.role,
        newUser.monthly_contract_hours,
        newUser.tax_class
      );

      toast({
        title: "Erfolgreich",
        description: "Benutzer wurde erstellt",
      });

      setIsCreateUserDialogOpen(false);
      setNewUser({ name: "", email: "", password: "", role: "AGENT", monthly_contract_hours: 160, tax_class: null });
      fetchData();
    } catch (error: any) {
      console.error('Error creating user:', error);
      toast({
        title: "Fehler",
        description: error.message || "Benutzer konnte nicht erstellt werden",
        variant: "destructive",
      });
    }
  };

  const handleCreateProject = async () => {
    try {
      // created_by wird automatisch per DB-Trigger gesetzt; wir senden es nicht mit
      const payload = {
        name: newProject.name,
        description: newProject.description || null,
      } as any;

      const { error } = await supabase
        .from('projects')
        .insert(payload);

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: "Projekt wurde erstellt",
      });

      setIsCreateProjectDialogOpen(false);
      setNewProject({ name: "", description: "" });
      fetchData();
    } catch (error: any) {
      console.error('Error creating project:', error);
      toast({
        title: "Fehler",
        description: error.message || "Projekt konnte nicht erstellt werden",
        variant: "destructive",
      });
    }
  };

  const handleBulkAssignUsers = async () => {
    if (!selectedProject || selectedUserIds.size === 0) return;

    try {
      const userIds = Array.from(selectedUserIds);
      let successCount = 0;
      
      for (const userId of userIds) {
        try {
          if (assignmentType === 'teamleader') {
            const { error } = await supabase
              .from('project_teamleaders')
              .insert({
                project_id: selectedProject.id,
                teamleader_id: userId
              });
            if (error) throw error;
          } else if (assignmentType === 'wmf') {
            const { error } = await supabase
              .from('project_wmf')
              .insert({
                project_id: selectedProject.id,
                wmf_id: userId
              });
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('project_agents')
              .insert({
                project_id: selectedProject.id,
                agent_id: userId
              });
            if (error) throw error;
          }
          successCount++;
        } catch (err) {
          console.error('Error assigning user:', err);
        }
      }

      toast({
        title: "Erfolgreich",
        description: `${successCount} ${assignmentType === 'teamleader' ? 'Teamleiter' : assignmentType === 'wmf' ? 'WMF' : 'Agenten'} wurden dem Projekt zugewiesen`,
      });

      setIsAssignDialogOpen(false);
      setSelectedProject(null);
      setSelectedUserIds(new Set());
      fetchData();
    } catch (error: any) {
      console.error('Error assigning users:', error);
      toast({
        title: "Fehler",
        description: "Zuweisung fehlgeschlagen",
        variant: "destructive",
      });
    }
  };

  const toggleUserSelection = (userId: string) => {
    const newSelection = new Set(selectedUserIds);
    if (newSelection.has(userId)) {
      newSelection.delete(userId);
    } else {
      newSelection.add(userId);
    }
    setSelectedUserIds(newSelection);
  };

  const selectAllAvailableUsers = () => {
    const allUserIds = getAvailableUsersForAssignment().map(user => user.id);
    setSelectedUserIds(new Set(allUserIds));
  };

  const handleAssignUser = async (userId: string) => {
    if (!selectedProject) return;

    try {
      if (assignmentType === 'teamleader') {
        const { error } = await supabase
          .from('project_teamleaders')
          .insert({
            project_id: selectedProject.id,
            teamleader_id: userId
          });
        if (error) throw error;
      } else if (assignmentType === 'wmf') {
        const { error } = await supabase
          .from('project_wmf')
          .insert({
            project_id: selectedProject.id,
            wmf_id: userId
          });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('project_agents')
          .insert({
            project_id: selectedProject.id,
            agent_id: userId
          });
        if (error) throw error;
      }

      toast({
        title: "Erfolgreich",
        description: `${assignmentType === 'teamleader' ? 'Teamleiter' : assignmentType === 'wmf' ? 'WMF' : 'Agent'} wurde dem Projekt zugewiesen`,
      });

      setIsAssignDialogOpen(false);
      setSelectedProject(null);
      fetchData();
    } catch (error: any) {
      console.error('Error assigning user:', error);
      toast({
        title: "Fehler",
        description: "Zuweisung fehlgeschlagen",
        variant: "destructive",
      });
    }
  };

  const handleRemoveFromProject = async (projectId: string, userId: string, type: 'teamleader' | 'agent' | 'wmf') => {
    if (!confirm("Sind Sie sicher, dass Sie diese Zuweisung entfernen möchten?")) {
      return;
    }

    try {
      if (type === 'teamleader') {
        const { error } = await supabase
          .from('project_teamleaders')
          .delete()
          .eq('project_id', projectId)
          .eq('teamleader_id', userId);
        if (error) throw error;
      } else if (type === 'wmf') {
        const { error } = await supabase
          .from('project_wmf')
          .delete()
          .eq('project_id', projectId)
          .eq('wmf_id', userId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('project_agents')
          .delete()
          .eq('project_id', projectId)
          .eq('agent_id', userId);
        if (error) throw error;
      }

      toast({
        title: "Erfolgreich",
        description: "Zuweisung wurde entfernt",
      });

      fetchData();
    } catch (error: any) {
      console.error('Error removing assignment:', error);
      toast({
        title: "Fehler",
        description: "Zuweisung konnte nicht entfernt werden",
        variant: "destructive",
      });
    }
  };

  const handleOpenWorkingHours = async (user: User) => {
    try {
      // Fetch current working hours for the user
      const { data, error } = await supabase
        .from('working_hours')
        .select('*')
        .eq('agent_id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setWorkingHours({
          plus_minus_hours: Number(data.plus_minus_hours) || 0,
          remaining_vacation_days: data.remaining_vacation_days || 20
        });
      } else {
        // Default values if no record exists
        setWorkingHours({
          plus_minus_hours: 0,
          remaining_vacation_days: 20
        });
      }

      setSelectedUser(user);
      setIsWorkingHoursDialogOpen(true);
    } catch (error: any) {
      console.error('Error fetching working hours:', error);
      toast({
        title: "Fehler",
        description: "Arbeitszeiten konnten nicht geladen werden",
        variant: "destructive",
      });
    }
  };

  const handleSaveWorkingHours = async () => {
    if (!selectedUser) return;

    try {
      const { error } = await supabase
        .from('working_hours')
        .upsert({
          agent_id: selectedUser.id,
          plus_minus_hours: workingHours.plus_minus_hours,
          remaining_vacation_days: workingHours.remaining_vacation_days,
        }, {
          onConflict: 'agent_id'
        });

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: "Arbeitszeiten wurden gespeichert",
      });

      setIsWorkingHoursDialogOpen(false);
      setSelectedUser(null);
      fetchData();
    } catch (error: any) {
      console.error('Error saving working hours:', error);
      toast({
        title: "Fehler",
        description: "Arbeitszeiten konnten nicht gespeichert werden",
        variant: "destructive",
      });
    }
  };

  const handleOpenEditUser = (user: User) => {
    setEditUser({
      name: user.name,
      email: user.email,
      role: user.role,
      monthly_contract_hours: user.monthly_contract_hours || 160,
      tax_class: (user as any).tax_class || null
    });
    setSelectedUser(user);
    setIsEditUserDialogOpen(true);
  };

  const handleSaveEditUser = async () => {
    if (!selectedUser) return;

    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: editUser.name,
          email: editUser.email,
          role: editUser.role,
          monthly_contract_hours: editUser.monthly_contract_hours,
          tax_class: editUser.tax_class
        })
        .eq('id', selectedUser.id);

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: "Benutzer wurde aktualisiert",
      });

      setIsEditUserDialogOpen(false);
      setSelectedUser(null);
      fetchData();
    } catch (error: any) {
      console.error('Error updating user:', error);
      toast({
        title: "Fehler",
        description: "Benutzer konnte nicht aktualisiert werden",
        variant: "destructive",
      });
    }
  };

  const handleDeleteAllAgentData = async (user: User) => {
    if (!confirm(`Sind Sie sicher, dass Sie ALLE Daten von ${user.name} löschen möchten? Dies umfasst Sales-Daten, Arbeitszeiten, Urlaubsanträge und Projektbelegungen. Diese Aktion kann nicht rückgängig gemacht werden!`)) {
      return;
    }

    try {
      // Delete sales data
      const { error: salesError } = await supabase
        .from('sales')
        .delete()
        .eq('agent_id', user.id);

      if (salesError) throw salesError;

      // Delete vacation requests
      const { error: vacationError } = await supabase
        .from('vacations')
        .delete()
        .eq('agent_id', user.id);

      if (vacationError) throw vacationError;

      // Delete working hours
      const { error: workingHoursError } = await supabase
        .from('working_hours')
        .delete()
        .eq('agent_id', user.id);

      if (workingHoursError) throw workingHoursError;

      // Delete weekly schedules
      const { error: schedulesError } = await supabase
        .from('weekly_schedules')
        .delete()
        .eq('agent_id', user.id);

      if (schedulesError) throw schedulesError;

      // Remove from project assignments
      const { error: projectAgentsError } = await supabase
        .from('project_agents')
        .delete()
        .eq('agent_id', user.id);

      if (projectAgentsError) throw projectAgentsError;

      toast({
        title: "Erfolgreich",
        description: `Alle Daten von ${user.name} wurden gelöscht`,
      });

      // Force refresh data to ensure UI updates
      await fetchData();
    } catch (error: any) {
      console.error('Error deleting agent data:', error);
      toast({
        title: "Fehler",
        description: "Agenten-Daten konnten nicht vollständig gelöscht werden",
        variant: "destructive",
      });
    }
  };

  const handleDeleteUser = async (userId: string, authUserId: string) => {
    if (!confirm("Sind Sie sicher, dass Sie diesen Benutzer löschen möchten? Der Benutzer wird aus dem System entfernt, kann sich aber weiterhin anmelden, falls der Auth-Account noch existiert.")) {
      return;
    }

    try {
      console.log('Starting user deletion for:', userId);
      
      // First delete all related data
      const user = users.find(u => u.id === userId);
      if (user && user.role === 'AGENT') {
        console.log('Deleting agent data for:', user.name);
        await handleDeleteAllAgentData(user);
      }
      
      // Remove from teamleader assignments if applicable
      console.log('Removing teamleader assignments...');
      const { error: teamleaderError } = await supabase
        .from('project_teamleaders')
        .delete()
        .eq('teamleader_id', userId);

      if (teamleaderError) {
        console.log('Teamleader deletion error (might be expected):', teamleaderError);
      }

      // Remove from agent assignments
      console.log('Removing agent assignments...');
      const { error: agentError } = await supabase
        .from('project_agents')
        .delete()
        .eq('agent_id', userId);

      if (agentError) {
        console.log('Agent assignment deletion error (might be expected):', agentError);
      }

      // Delete the user record from our users table
      console.log('Deleting user record...');
      const { error: userError } = await supabase
        .from('users')
        .delete()
        .eq('id', userId);

      if (userError) {
        console.error('User deletion error:', userError);
        throw userError;
      }

      console.log('User deletion completed successfully');

      toast({
        title: "Erfolgreich",
        description: "Benutzer wurde aus dem System entfernt",
      });

      // Force refresh data to ensure UI updates
      await fetchData();
    } catch (error: any) {
      console.error('Error deleting user:', error);
      toast({
        title: "Fehler",
        description: "Benutzer konnte nicht gelöscht werden: " + (error.message || "Unbekannter Fehler"),
        variant: "destructive",
      });
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!confirm("Sind Sie sicher, dass Sie dieses Projekt löschen möchten?")) {
      return;
    }

    try {
      const { error } = await supabase
        .from('projects')
        .delete()
        .eq('id', projectId);

      if (error) throw error;

      toast({
        title: "Erfolgreich",
        description: "Projekt wurde gelöscht",
      });

      fetchData();
    } catch (error: any) {
      console.error('Error deleting project:', error);
      toast({
        title: "Fehler",
        description: "Projekt konnte nicht gelöscht werden",
        variant: "destructive",
      });
    }
  };

  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Sort users by role priority (HR > TEAMLEADER > AGENT) and then by name
  const sortedUsers = filteredUsers.sort((a, b) => {
    const roleOrder = { 'HR': 0, 'TEAMLEADER': 1, 'AGENT': 2 };
    const roleComparison = roleOrder[a.role] - roleOrder[b.role];
    if (roleComparison !== 0) return roleComparison;
    return a.name.localeCompare(b.name);
  });

  const toggleProjectExpansion = (projectId: string) => {
    const newExpanded = new Set(expandedProjects);
    if (newExpanded.has(projectId)) {
      newExpanded.delete(projectId);
    } else {
      newExpanded.add(projectId);
    }
    setExpandedProjects(newExpanded);
  };

  const getRoleBadge = (role: string) => {
    const variant = role === 'HR' ? 'destructive' : 
                    role === 'TEAMLEADER' ? 'default' : 
                    role === 'WMF' ? 'outline' : 
                    'secondary';
    const displayRole = role === 'WMF' ? 'WMF' : role;
    return <Badge variant={variant}>{displayRole}</Badge>;
  };

  const getAvailableUsersForAssignment = () => {
    if (!selectedProject) return [];
    
    const assignedUserIds = assignmentType === 'teamleader' 
      ? selectedProject.teamleaders?.map(tl => tl.id) || []
      : assignmentType === 'wmf'
      ? selectedProject.wmfs?.map(w => w.id) || []
      : selectedProject.agents?.map(a => a.id) || [];
    
    return users.filter(user => {
      const correctRole = assignmentType === 'teamleader' 
        ? user.role === 'TEAMLEADER' 
        : assignmentType === 'wmf'
        ? user.role === 'WMF'
        : user.role === 'AGENT';
      return correctRole && !assignedUserIds.includes(user.id);
    });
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
      <div className="space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">HR Management</h1>
          <div className="flex flex-col sm:flex-row gap-2">
            <Dialog open={isCreateProjectDialogOpen} onOpenChange={setIsCreateProjectDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Building className="mr-2 h-4 w-4" />
                  Projekt erstellen
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Neues Projekt erstellen</DialogTitle>
                  <DialogDescription className="sr-only">
                    Formular zum Erstellen eines neuen Projekts
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="project-name">Name</Label>
                    <Input
                      id="project-name"
                      value={newProject.name}
                      onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                      placeholder="Projektname"
                    />
                  </div>
                  <div>
                    <Label htmlFor="project-description">Beschreibung</Label>
                    <Input
                      id="project-description"
                      value={newProject.description}
                      onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                      placeholder="Projektbeschreibung"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button onClick={handleCreateProject}>Projekt erstellen</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Button onClick={() => setIsBulkCreateDialogOpen(true)} variant="outline">
              <Users className="mr-2 h-4 w-4" />
              Mehrere Benutzer erstellen
            </Button>

            <Dialog open={isCreateUserDialogOpen} onOpenChange={setIsCreateUserDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Benutzer erstellen
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Neuen Benutzer erstellen</DialogTitle>
                  <DialogDescription className="sr-only">
                    Formular zum Erstellen eines neuen Benutzers
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="user-name">Name</Label>
                    <Input
                      id="user-name"
                      value={newUser.name}
                      onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                      placeholder="Vollständiger Name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="user-email">E-Mail</Label>
                    <Input
                      id="user-email"
                      type="email"
                      value={newUser.email}
                      onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                      placeholder="email@example.com"
                    />
                  </div>
                  <div>
                    <Label htmlFor="user-password">Passwort</Label>
                    <Input
                      id="user-password"
                      type="password"
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      placeholder="Sicheres Passwort"
                    />
                  </div>
                  <div>
                    <Label htmlFor="user-role">Rolle</Label>
                    <Select value={newUser.role} onValueChange={(value: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF') => setNewUser({ ...newUser, role: value })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AGENT">Agent</SelectItem>
                        <SelectItem value="TEAMLEADER">Teamleiter</SelectItem>
                        <SelectItem value="HR">HR</SelectItem>
                        <SelectItem value="WMF">WMF (Workforce Management)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="monthly-hours">Monatliche Vertragsstunden</Label>
                    <Input
                      id="monthly-hours"
                      type="number"
                      min="0"
                      max="240"
                      step="1"
                      value={newUser.monthly_contract_hours}
                      onChange={(e) => setNewUser({ ...newUser, monthly_contract_hours: Number(e.target.value) })}
                      placeholder="160"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Standard: 160 Stunden/Monat (Vollzeit). Wichtig für WMF-Planung.
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="tax-class">Steuerklasse</Label>
                    <Select 
                      value={newUser.tax_class?.toString() || ""} 
                      onValueChange={(value) => setNewUser({ ...newUser, tax_class: value ? Number(value) : null })}
                    >
                      <SelectTrigger id="tax-class">
                        <SelectValue placeholder="Steuerklasse wählen" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Steuerklasse 1 (Kosovo)</SelectItem>
                        <SelectItem value="2">Steuerklasse 2 (Ausländische Staatsbürgerschaft)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      Steuerklasse des Mitarbeiters für Gehaltsabrechnung.
                    </p>
                  </div>
                </div>
                <DialogFooter>
                  <Button onClick={handleCreateUser}>Benutzer erstellen</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Projects Overview */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building className="h-5 w-5" />
              Projekte Übersicht
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {projects.map((project) => (
              <Collapsible key={project.id}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border rounded-lg">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <CollapsibleTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleProjectExpansion(project.id)}
                      >
                        {expandedProjects.has(project.id) ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </Button>
                    </CollapsibleTrigger>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-sm sm:text-base truncate">{project.name}</h3>
                      {project.description && (
                        <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">{project.description}</p>
                      )}
                      <div className="flex gap-2 mt-2 sm:hidden">
                        <Badge variant="outline" className="text-xs">{project.teamleaders.length} TL</Badge>
                        <Badge variant="outline" className="text-xs">{project.agents.length} Agenten</Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="hidden sm:flex items-center gap-2">
                      <Badge variant="outline">{project.teamleaders.length} Teamleiter</Badge>
                      <Badge variant="outline">{project.agents.length} Agenten</Badge>
                      <Badge variant="outline" className="bg-purple-50">{project.wmfs?.length || 0} WMF</Badge>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 sm:flex-none"
                          onClick={() => {
                            setSelectedProject(project);
                            setAssignmentType('teamleader');
                            setIsAssignDialogOpen(true);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          <span className="hidden sm:inline">TL</span>
                          <span className="sm:hidden">Teamleiter</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 sm:flex-none"
                          onClick={() => {
                            setSelectedProject(project);
                            setAssignmentType('agent');
                            setIsAssignDialogOpen(true);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Agent
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 sm:flex-none bg-purple-50"
                          onClick={() => {
                            setSelectedProject(project);
                            setAssignmentType('wmf');
                            setIsAssignDialogOpen(true);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          WMF
                        </Button>
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        className="w-full sm:w-auto"
                        onClick={() => handleDeleteProject(project.id)}
                      >
                        <Trash2 className="h-4 w-4 mr-1 sm:mr-0" />
                        <span className="sm:hidden">Löschen</span>
                      </Button>
                    </div>
                  </div>
                </div>

                <CollapsibleContent className="px-4 pb-4">
                  <div className="space-y-4 mt-4">
                     {/* Teamleaders */}
                     {project.teamleaders.length > 0 && (
                       <div>
                         <h4 className="font-medium mb-2 text-sm">Teamleiter</h4>
                         <div className="grid gap-2">
                           {project.teamleaders.map((teamleader) => (
                             <div key={teamleader.id} className="flex items-center justify-between p-3 bg-muted rounded text-sm">
                               <span className="truncate pr-2">{teamleader.name}</span>
                               <Button
                                 variant="outline"
                                 size="sm"
                                 onClick={() => handleRemoveFromProject(project.id, teamleader.id, 'teamleader')}
                                 title="Aus Projekt entfernen"
                               >
                                 <X className="h-4 w-4" />
                               </Button>
                             </div>
                           ))}
                         </div>
                       </div>
                     )}

                     {/* Agents */}
                     {project.agents.length > 0 && (
                       <div>
                         <h4 className="font-medium mb-2 text-sm">Agenten</h4>
                         <div className="grid gap-2">
                           {project.agents.map((agent) => (
                             <div key={agent.id} className="flex items-center justify-between p-3 bg-muted rounded text-sm">
                               <span className="truncate pr-2">{agent.name}</span>
                               <div className="flex gap-2 flex-shrink-0">
                                 <Button
                                   variant="outline"
                                   size="sm"
                                   onClick={() => handleOpenWorkingHours(agent)}
                                   title="Arbeitszeiten bearbeiten"
                                 >
                                   <Clock className="h-4 w-4" />
                                 </Button>
                                 <Button
                                   variant="outline"
                                   size="sm"
                                   onClick={() => handleRemoveFromProject(project.id, agent.id, 'agent')}
                                   title="Aus Projekt entfernen"
                                 >
                                   <X className="h-4 w-4" />
                                 </Button>
                               </div>
                             </div>
                           ))}
                         </div>
                       </div>
                     )}

                     {/* WMF Users */}
                     {project.wmfs && project.wmfs.length > 0 && (
                       <div className="border-t pt-4">
                         <h4 className="font-medium mb-2 text-sm flex items-center gap-2">
                           <Badge variant="secondary" className="bg-purple-100">WMF</Badge>
                           WMF-Benutzer
                         </h4>
                         <div className="grid gap-2">
                           {project.wmfs.map((wmf) => (
                             <div key={wmf.id} className="flex items-center justify-between p-3 bg-purple-50 rounded text-sm">
                               <div className="flex items-center gap-2">
                                 <span className="truncate pr-2">{wmf.name}</span>
                                 <span className="text-xs text-muted-foreground">({wmf.email})</span>
                               </div>
                               <Button
                                 variant="outline"
                                 size="sm"
                                 onClick={() => handleRemoveFromProject(project.id, wmf.id, 'wmf')}
                                 title="Aus Projekt entfernen"
                               >
                                 <X className="h-4 w-4 text-destructive" />
                               </Button>
                             </div>
                           ))}
                         </div>
                       </div>
                     )}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            ))}
          </CardContent>
        </Card>

        {/* Users Management */}
        <Card>
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Users className="h-4 w-4 sm:h-5 sm:w-5" />
              Benutzer Verwaltung
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 sm:p-6">
            <div className="space-y-4 p-4 sm:p-0">
              <div className="flex items-center space-x-2">
                <Search className="h-4 w-4" />
                <Input
                  placeholder="Benutzer suchen..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full sm:max-w-sm"
                />
              </div>

              {/* Mobile View */}
              <div className="sm:hidden space-y-3">
                {sortedUsers.map((user) => (
                  <div key={user.id} className="border rounded-lg p-4 space-y-3">
                    <div className="flex justify-between items-start">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-sm truncate">{user.name}</h3>
                        <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                        <div className="flex items-center gap-2 mt-1">
                          {getRoleBadge(user.role)}
                          <span className="text-xs text-muted-foreground">
                            {new Date(user.created_at).toLocaleDateString('de-DE')}
                          </span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex flex-col gap-2">
                      {user.role === 'AGENT' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full justify-start"
                          onClick={() => handleOpenWorkingHours(user)}
                        >
                          <Clock className="h-4 w-4 mr-2" />
                          Arbeitszeiten bearbeiten
                        </Button>
                      )}
                      
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="w-full">
                            <MoreVertical className="h-4 w-4 mr-2" />
                            Weitere Aktionen
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="center" className="w-48">
                          {user.role === 'AGENT' && (
                            <DropdownMenuItem
                              onClick={() => handleDeleteAllAgentData(user)}
                              className="text-orange-600 focus:text-orange-600"
                            >
                              <Database className="mr-2 h-4 w-4" />
                              Alle Daten löschen
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() => handleDeleteUser(user.id, user.auth_user_id)}
                            className="text-red-600 focus:text-red-600"
                          >
                            <UserX className="mr-2 h-4 w-4" />
                            Benutzer löschen
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop View */}
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>E-Mail</TableHead>
                      <TableHead>Rolle</TableHead>
                      <TableHead>Monatl. Stunden</TableHead>
                      <TableHead>Steuerklasse</TableHead>
                      <TableHead>Erstellt</TableHead>
                      <TableHead>Aktionen</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedUsers.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{getRoleBadge(user.role)}</TableCell>
                        <TableCell>
                          {user.role === 'AGENT' ? (
                            <span className="font-medium">{user.monthly_contract_hours || 160}h</span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {user.tax_class ? (
                            <Badge variant="outline">
                              {user.tax_class === 1 ? 'Kosovo' : 'Ausland'}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {new Date(user.created_at).toLocaleDateString('de-DE')}
                        </TableCell>
                         <TableCell>
                           <div className="flex gap-2">
                             <Button
                               variant="outline"
                               size="sm"
                               onClick={() => handleOpenEditUser(user)}
                             >
                               <Edit className="h-4 w-4" />
                             </Button>
                             {user.role === 'AGENT' && (
                               <Button
                                 variant="outline"
                                 size="sm"
                                 onClick={() => handleOpenWorkingHours(user)}
                                 title="Arbeitszeiten und Urlaubstage bearbeiten"
                               >
                                 <Clock className="h-4 w-4" />
                               </Button>
                             )}
                             
                             <DropdownMenu>
                               <DropdownMenuTrigger asChild>
                                 <Button variant="outline" size="sm">
                                   <MoreVertical className="h-4 w-4" />
                                 </Button>
                               </DropdownMenuTrigger>
                               <DropdownMenuContent align="end">
                                 {user.role === 'AGENT' && (
                                   <DropdownMenuItem
                                     onClick={() => handleDeleteAllAgentData(user)}
                                     className="text-orange-600 focus:text-orange-600"
                                   >
                                     <Database className="mr-2 h-4 w-4" />
                                     Alle Daten löschen
                                   </DropdownMenuItem>
                                 )}
                                 <DropdownMenuItem
                                   onClick={() => handleDeleteUser(user.id, user.auth_user_id)}
                                   className="text-red-600 focus:text-red-600"
                                 >
                                   <UserX className="mr-2 h-4 w-4" />
                                   Benutzer löschen
                                 </DropdownMenuItem>
                               </DropdownMenuContent>
                             </DropdownMenu>
                           </div>
                         </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Assignment Dialog */}
        <Dialog open={isAssignDialogOpen} onOpenChange={(open) => {
          setIsAssignDialogOpen(open);
          if (!open) {
            setSelectedUserIds(new Set());
          }
        }}>
          <DialogContent className="sm:max-w-2xl mx-4">
            <DialogHeader>
              <DialogTitle className="text-lg">
                {assignmentType === 'teamleader' ? 'Teamleiter' : assignmentType === 'wmf' ? 'WMF' : 'Agenten'} zu Projekt zuweisen
              </DialogTitle>
              <DialogDescription className="text-sm">
                Wählen Sie {assignmentType === 'teamleader' ? 'Teamleiter' : assignmentType === 'wmf' ? 'WMF' : 'Agenten'} aus, 
                die Sie zu "{selectedProject?.name}" zuweisen möchten.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="max-h-96 overflow-y-auto border rounded-md p-4">
                {getAvailableUsersForAssignment().length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-4">
                    Keine verfügbaren {assignmentType === 'teamleader' ? 'Teamleiter' : assignmentType === 'wmf' ? 'WMF' : 'Agenten'} gefunden.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {getAvailableUsersForAssignment().map((user) => (
                      <div 
                        key={user.id} 
                        className={cn(
                          "flex items-center justify-between p-3 border rounded cursor-pointer transition-colors",
                          selectedUserIds.has(user.id) ? "bg-primary/10 border-primary" : "hover:bg-muted"
                        )}
                        onClick={() => toggleUserSelection(user.id)}
                      >
                        <div className="min-w-0 flex-1 flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={selectedUserIds.has(user.id)}
                            onChange={() => toggleUserSelection(user.id)}
                            className="h-4 w-4"
                            onClick={(e) => e.stopPropagation()}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-sm truncate">{user.name}</div>
                            <div className="text-xs text-muted-foreground truncate">{user.email}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setIsAssignDialogOpen(false)} className="w-full sm:w-auto">
                Abbrechen
              </Button>
              <Button 
                variant="secondary"
                onClick={selectAllAvailableUsers}
                disabled={getAvailableUsersForAssignment().length === 0}
                className="w-full sm:w-auto"
              >
                Alle auswählen
              </Button>
              <Button 
                onClick={handleBulkAssignUsers}
                disabled={selectedUserIds.size === 0}
                className="w-full sm:w-auto"
              >
                <UserPlus className="h-4 w-4 mr-2" />
                {selectedUserIds.size} {assignmentType === 'teamleader' ? 'Teamleiter' : assignmentType === 'wmf' ? 'WMF' : 'Agenten'} zuweisen
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit User Dialog */}
        <Dialog open={isEditUserDialogOpen} onOpenChange={setIsEditUserDialogOpen}>
          <DialogContent className="sm:max-w-md mx-4">
            <DialogHeader>
              <DialogTitle className="text-lg">Benutzer bearbeiten</DialogTitle>
              <DialogDescription className="text-sm">
                Daten für {selectedUser?.name} bearbeiten
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  value={editUser.name}
                  onChange={(e) => setEditUser({ ...editUser, name: e.target.value })}
                  placeholder="Vollständiger Name"
                />
              </div>
              <div>
                <Label htmlFor="edit-email">E-Mail</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={editUser.email}
                  onChange={(e) => setEditUser({ ...editUser, email: e.target.value })}
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <Label htmlFor="edit-role">Rolle</Label>
                <Select value={editUser.role} onValueChange={(value: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF') => setEditUser({ ...editUser, role: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AGENT">Agent</SelectItem>
                    <SelectItem value="TEAMLEADER">Teamleiter</SelectItem>
                    <SelectItem value="HR">HR</SelectItem>
                    <SelectItem value="WMF">WMF (Workforce Management)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {editUser.role === 'AGENT' && (
                <>
                  <div>
                    <Label htmlFor="edit-monthly-hours">Monatliche Vertragsstunden</Label>
                    <Input
                      id="edit-monthly-hours"
                      type="number"
                      min="0"
                      max="240"
                      step="1"
                      value={editUser.monthly_contract_hours}
                      onChange={(e) => setEditUser({ ...editUser, monthly_contract_hours: Number(e.target.value) })}
                      placeholder="160"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Standard: 160 Stunden/Monat (Vollzeit). Wichtig für WMF-Planung.
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="edit-tax-class">Steuerklasse</Label>
                    <Select 
                      value={editUser.tax_class?.toString() || ""} 
                      onValueChange={(value) => setEditUser({ ...editUser, tax_class: value ? Number(value) : null })}
                    >
                      <SelectTrigger id="edit-tax-class">
                        <SelectValue placeholder="Steuerklasse wählen" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Steuerklasse 1 (Kosovo)</SelectItem>
                        <SelectItem value="2">Steuerklasse 2 (Ausländische Staatsbürgerschaft)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      Steuerklasse des Mitarbeiters für Gehaltsabrechnung.
                    </p>
                  </div>
                </>
              )}
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setIsEditUserDialogOpen(false)} className="w-full sm:w-auto">
                Abbrechen
              </Button>
              <Button onClick={handleSaveEditUser} className="w-full sm:w-auto">
                Speichern
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Working Hours Dialog */}
        <Dialog open={isWorkingHoursDialogOpen} onOpenChange={setIsWorkingHoursDialogOpen}>
          <DialogContent className="sm:max-w-md mx-4">
            <DialogHeader>
              <DialogTitle className="text-lg">Arbeitszeiten verwalten</DialogTitle>
              <DialogDescription className="text-sm">
                Arbeitszeiten für {selectedUser?.name} bearbeiten
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="plus-hours" className="text-sm">Plus-/Minusstunden</Label>
                <Input
                  id="plus-hours"
                  type="number"
                  step="0.5"
                  value={workingHours.plus_minus_hours}
                  onChange={(e) => setWorkingHours({ 
                    ...workingHours, 
                    plus_minus_hours: parseFloat(e.target.value) || 0 
                  })}
                  className="text-sm"
                />
              </div>
              <div>
                <Label htmlFor="vacation-days" className="text-sm">Verbleibende Urlaubstage</Label>
                <Input
                  id="vacation-days"
                  type="number"
                  value={workingHours.remaining_vacation_days}
                  onChange={(e) => setWorkingHours({ 
                    ...workingHours, 
                    remaining_vacation_days: parseInt(e.target.value) || 0 
                  })}
                  className="text-sm"
                />
              </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setIsWorkingHoursDialogOpen(false)} className="w-full sm:w-auto">
                Abbrechen
              </Button>
              <Button onClick={handleSaveWorkingHours} className="w-full sm:w-auto">
                Speichern
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Bulk User Upload Dialog */}
        <BulkUserUpload
          isOpen={isBulkUploadDialogOpen}
          onClose={() => setIsBulkUploadDialogOpen(false)}
          onSuccess={fetchData}
        />

        {/* Bulk Create Users Dialog */}
        <Dialog open={isBulkCreateDialogOpen} onOpenChange={setIsBulkCreateDialogOpen}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Mehrere Benutzer erstellen</DialogTitle>
              <DialogDescription>
                Geben Sie die Namen ein (ein Name pro Zeile). Die Email-Adressen werden automatisch generiert.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="bulk-role">Rolle</Label>
                  <Select value={bulkUserRole} onValueChange={(value: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF') => setBulkUserRole(value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AGENT">Agent</SelectItem>
                      <SelectItem value="TEAMLEADER">Teamleiter</SelectItem>
                      <SelectItem value="HR">HR</SelectItem>
                      <SelectItem value="WMF">WMF (Workforce Management)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="bulk-project">Projekt (optional)</Label>
                  <Select value={bulkUserProjectId || "none"} onValueChange={(value) => setBulkUserProjectId(value === "none" ? "" : value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Kein Projekt" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Kein Projekt</SelectItem>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.name}{project.description ? ` (${project.description})` : ''}
                        </SelectItem>
                       ))}
                    </SelectContent>
                  </Select>
                  {bulkUserRole === 'HR' && bulkUserProjectId && (
                    <p className="text-xs text-muted-foreground mt-1">
                      HR-Benutzer werden nicht Projekten zugewiesen
                    </p>
                  )}
                </div>
              </div>
              <div>
                <Label htmlFor="bulk-names">Namen (ein Name pro Zeile)</Label>
                <textarea
                  id="bulk-names"
                  className="w-full min-h-[300px] p-3 border rounded-md font-mono text-sm"
                  placeholder="Max Mustermann&#10;Anna Schmidt&#10;Peter Weber"
                  value={bulkUserNames}
                  onChange={(e) => setBulkUserNames(e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-2">
                  Format: Vorname Nachname (z.B. "Robert Ahtiri" → roahtiri@fline.de)
                  <br />
                  Passwort wird automatisch auf "123456" gesetzt
                  <br />
                  Bei doppelten Namen wird eine Zahl angehängt (z.B. roahtiri2@fline.de)
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsBulkCreateDialogOpen(false)}>
                Abbrechen
              </Button>
              <Button onClick={handleBulkCreateUsers}>
                <UserPlus className="mr-2 h-4 w-4" />
                Benutzer erstellen
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}