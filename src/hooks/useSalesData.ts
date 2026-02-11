import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Sales } from '@/types';
import { useToast } from '@/hooks/use-toast';

export function useSalesData(agentId?: string, dateRange?: { start: string; end: string }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [sales, setSales] = useState<Sales[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchSales();
    }
  }, [user, agentId, dateRange]);

  const fetchSales = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('sales')
        .select('*')
        .order('date', { ascending: false });

      if (agentId) {
        query = query.eq('agent_id', agentId);
      }

      if (dateRange) {
        query = query
          .gte('date', dateRange.start)
          .lte('date', dateRange.end);
      }

      const { data, error } = await query;

      if (error) throw error;
      setSales((data || []) as Sales[]);
    } catch (error) {
      console.error('Error fetching sales data:', error);
      toast({
        title: 'Fehler',
        description: 'Verkaufsdaten konnten nicht geladen werden.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const createSalesEntry = async (salesData: {
    project_id: string;
    agent_id: string;
    category: string;
    calls: number;
    sales: number;
    cancellations: number;
    date: string;
  }) => {
    try {
      const { data, error } = await supabase
        .from('sales')
        .insert(salesData as any)
        .select()
        .single();

      if (error) throw error;

      await fetchSales();
      
      toast({
        title: 'Erfolgreich gespeichert',
        description: 'Verkaufsdaten wurden eingetragen.',
      });

      return data;
    } catch (error) {
      console.error('Error creating sales entry:', error);
      toast({
        title: 'Fehler',
        description: 'Verkaufsdaten konnten nicht gespeichert werden.',
        variant: 'destructive',
      });
      throw error;
    }
  };

  const updateSalesEntry = async (salesId: string, updates: Partial<Sales>) => {
    try {
      const { data, error } = await supabase
        .from('sales')
        .update(updates)
        .eq('id', salesId)
        .select()
        .single();

      if (error) throw error;

      await fetchSales();
      
      toast({
        title: 'Erfolgreich aktualisiert',
        description: 'Verkaufsdaten wurden geändert.',
      });

      return data;
    } catch (error) {
      console.error('Error updating sales entry:', error);
      toast({
        title: 'Fehler',
        description: 'Verkaufsdaten konnten nicht aktualisiert werden.',
        variant: 'destructive',
      });
      throw error;
    }
  };

  const deleteSalesEntry = async (salesId: string) => {
    try {
      const { error } = await supabase
        .from('sales')
        .delete()
        .eq('id', salesId);

      if (error) throw error;

      await fetchSales();
      
      toast({
        title: 'Erfolgreich gelöscht',
        description: 'Verkaufsdaten wurden entfernt.',
      });
    } catch (error) {
      console.error('Error deleting sales entry:', error);
      toast({
        title: 'Fehler',
        description: 'Verkaufsdaten konnten nicht gelöscht werden.',
        variant: 'destructive',
      });
      throw error;
    }
  };

  return {
    sales,
    loading,
    fetchSales,
    createSalesEntry,
    updateSalesEntry,
    deleteSalesEntry,
  };
}