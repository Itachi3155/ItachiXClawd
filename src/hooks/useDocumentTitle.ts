import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';

const getRoleLabel = (role: string | null): string => {
  if (!role) return 'Anmelden';
  
  switch (role.toLowerCase()) {
    case 'teamleader':
      return 'Teamleiter';
    case 'agent':
      return 'Agent';
    case 'wmf':
      return 'WMF';
    case 'hr':
      return 'HR';
    default:
      return 'Anmelden';
  }
};

export const useDocumentTitle = () => {
  const { userRole, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    
    const roleLabel = getRoleLabel(userRole);
    document.title = `Fline.Cloud - ${roleLabel}`;
  }, [userRole, loading]);
};

export default useDocumentTitle;
