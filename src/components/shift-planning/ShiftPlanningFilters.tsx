import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, X, Filter, Users, Clock } from 'lucide-react';
import { ShiftTemplate } from './ShiftTemplateSelector';

export interface FilterOptions {
  searchTerm: string;
  shiftType: string;
  availability: string;
  viewMode: 'compact' | 'standard' | 'detailed';
}

interface ShiftPlanningFiltersProps {
  filters: FilterOptions;
  onFiltersChange: (filters: FilterOptions) => void;
  templates: ShiftTemplate[];
  totalAgents: number;
  filteredAgents: number;
}

export function ShiftPlanningFilters({
  filters,
  onFiltersChange,
  templates,
  totalAgents,
  filteredAgents,
}: ShiftPlanningFiltersProps) {
  const hasActiveFilters = filters.searchTerm || filters.shiftType !== 'all' || filters.availability !== 'all';

  const clearFilters = () => {
    onFiltersChange({
      searchTerm: '',
      shiftType: 'all',
      availability: 'all',
      viewMode: filters.viewMode,
    });
  };

  return (
    <div className="space-y-4 mb-6 p-4 bg-muted/30 rounded-lg border">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <h3 className="font-semibold text-sm">Filter & Ansicht</h3>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs">
            <Users className="h-3 w-3 mr-1" />
            {filteredAgents} / {totalAgents}
          </Badge>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="h-7 text-xs"
            >
              <X className="h-3 w-3 mr-1" />
              Filter zurücksetzen
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Name suchen..."
            value={filters.searchTerm}
            onChange={(e) => onFiltersChange({ ...filters, searchTerm: e.target.value })}
            className="pl-9"
          />
        </div>

        {/* Shift Type Filter */}
        <Select
          value={filters.shiftType}
          onValueChange={(value) => onFiltersChange({ ...filters, shiftType: value })}
        >
          <SelectTrigger>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              <SelectValue placeholder="Schichttyp" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle Schichten</SelectItem>
            {templates.map((template) => (
              <SelectItem key={template.id} value={template.id}>
                {template.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Availability Filter */}
        <Select
          value={filters.availability}
          onValueChange={(value) => onFiltersChange({ ...filters, availability: value })}
        >
          <SelectTrigger>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              <SelectValue placeholder="Verfügbarkeit" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle Agenten</SelectItem>
            <SelectItem value="assigned">Mit Schicht</SelectItem>
            <SelectItem value="unassigned">Ohne Schicht</SelectItem>
          </SelectContent>
        </Select>

        {/* View Mode */}
        <Select
          value={filters.viewMode}
          onValueChange={(value: any) => onFiltersChange({ ...filters, viewMode: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Ansicht" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="compact">Kompakt</SelectItem>
            <SelectItem value="standard">Standard</SelectItem>
            <SelectItem value="detailed">Detailliert</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
