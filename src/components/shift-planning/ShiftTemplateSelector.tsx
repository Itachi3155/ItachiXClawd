import { Clock, Settings2 } from "lucide-react";
import { useState } from "react";
import { ShiftTemplateEditor } from "./ShiftTemplateEditor";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { SHIFT_COLORS } from "@/lib/constants/shiftColors";

export interface ShiftTemplate {
  id: string;
  name: string;
  start: string;
  end: string;
  hours: number;
  color: string;
  bgColor: string;
  borderColor?: string;
}

// Farben aus SHIFT_COLORS extrahieren (inkl. dark: Varianten)
const getColorClasses = (colorString: string) => {
  const parts = colorString.split(' ');
  const bgColor = parts.find(p => p.startsWith('bg-')) || '';
  // Text-Farben inkl. dark: Varianten zusammenfassen
  const textColors = parts.filter(p => p.startsWith('text-') || p.startsWith('dark:text-')).join(' ');
  const borderColor = parts.find(p => p.startsWith('border-')) || '';
  return { bgColor, textColor: textColors, borderColor };
};

export const SHIFT_TEMPLATES: ShiftTemplate[] = [
  {
    id: 'Frühschicht',
    name: 'Frühschicht',
    start: '08:00',
    end: '16:30',
    hours: 8.5,
    ...(() => {
      const c = getColorClasses(SHIFT_COLORS.Frühschicht);
      return { color: c.textColor, bgColor: c.bgColor, borderColor: c.borderColor };
    })()
  },
  {
    id: 'Mittelschicht',
    name: 'Mittelschicht',
    start: '09:30',
    end: '18:00',
    hours: 8.5,
    ...(() => {
      const c = getColorClasses(SHIFT_COLORS.Mittelschicht);
      return { color: c.textColor, bgColor: c.bgColor, borderColor: c.borderColor };
    })()
  },
  {
    id: 'Spätschicht',
    name: 'Spätschicht',
    start: '11:30',
    end: '20:00',
    hours: 8.5,
    ...(() => {
      const c = getColorClasses(SHIFT_COLORS.Spätschicht);
      return { color: c.textColor, bgColor: c.bgColor, borderColor: c.borderColor };
    })()
  },
  {
    id: 'wochenende_frueh',
    name: 'Sa Früh',
    start: '09:00',
    end: '17:30',
    hours: 8.5,
    ...(() => {
      const c = getColorClasses(SHIFT_COLORS.Wochenende_Früh);
      return { color: c.textColor, bgColor: c.bgColor, borderColor: c.borderColor };
    })()
  },
  {
    id: 'wochenende_spaet',
    name: 'Sa Spät',
    start: '09:30',
    end: '18:00',
    hours: 8.5,
    ...(() => {
      const c = getColorClasses(SHIFT_COLORS.Wochenende_Spät);
      return { color: c.textColor, bgColor: c.bgColor, borderColor: c.borderColor };
    })()
  },
  {
    id: 'teilzeit_6h',
    name: 'Teilzeit 6h',
    start: '09:00',
    end: '15:00',
    hours: 6.0,
    ...(() => {
      const c = getColorClasses(SHIFT_COLORS.Teilzeit_6h);
      return { color: c.textColor, bgColor: c.bgColor, borderColor: c.borderColor };
    })()
  },
  {
    id: 'teilzeit_4h',
    name: 'Teilzeit 4h',
    start: '09:00',
    end: '13:00',
    hours: 4.0,
    ...(() => {
      const c = getColorClasses(SHIFT_COLORS.Teilzeit_4h);
      return { color: c.textColor, bgColor: c.bgColor, borderColor: c.borderColor };
    })()
  }
];

interface ShiftTemplateSelectorProps {
  onSelect: (template: ShiftTemplate) => void;
  selectedTemplate?: string;
  templates: ShiftTemplate[];
  onTemplateUpdate: (template: ShiftTemplate) => void;
  className?: string;
}

export function ShiftTemplateSelector({ 
  onSelect, 
  selectedTemplate,
  templates,
  onTemplateUpdate,
  className
}: ShiftTemplateSelectorProps) {
  const [editingTemplate, setEditingTemplate] = useState<ShiftTemplate | null>(null);

  return (
    <>
      <Card className={cn("p-4 bg-card border-border", className)}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {templates.map((template) => {
            const isSelected = selectedTemplate === template.id;
            
            // Fallback border colors based on template color or name
            const getBorderColor = () => {
              if (template.borderColor) return template.borderColor;
              
              const colorStr = template.color.toLowerCase();
              const nameStr = template.name.toLowerCase();
              const idStr = template.id.toLowerCase();
              
              // Check color class
              if (colorStr.includes('blue')) return 'border-blue-500';
              if (colorStr.includes('emerald')) return 'border-emerald-500';
              if (colorStr.includes('green')) return 'border-green-500';
              if (colorStr.includes('orange')) return 'border-orange-500';
              if (colorStr.includes('violet')) return 'border-violet-500';
              if (colorStr.includes('purple')) return 'border-purple-500';
              if (colorStr.includes('pink')) return 'border-pink-500';
              if (colorStr.includes('amber')) return 'border-amber-500';
              if (colorStr.includes('yellow')) return 'border-yellow-500';
              if (colorStr.includes('cyan')) return 'border-cyan-500';
              if (colorStr.includes('teal')) return 'border-teal-500';
              if (colorStr.includes('red')) return 'border-red-500';
              if (colorStr.includes('rose')) return 'border-rose-500';
              if (colorStr.includes('indigo')) return 'border-indigo-500';
              if (colorStr.includes('lime')) return 'border-lime-500';
              if (colorStr.includes('sky')) return 'border-sky-500';
              if (colorStr.includes('fuchsia')) return 'border-fuchsia-500';
              
              // Check name/id for shift type
              if (nameStr.includes('früh') || idStr.includes('frueh')) return 'border-blue-500';
              if (nameStr.includes('mittel')) return 'border-emerald-500';
              if (nameStr.includes('spät') || idStr.includes('spaet')) return 'border-orange-500';
              if (nameStr.includes('samstag') || nameStr.includes('sa ') || idStr.includes('wochenende')) {
                if (nameStr.includes('spät') || idStr.includes('spaet')) return 'border-pink-500';
                return 'border-violet-500';
              }
              if (nameStr.includes('teilzeit')) return 'border-amber-500';
              
              return 'border-primary';
            };
            
            return (
              <div 
                key={template.id} 
                className="relative group"
              >
                <button
                  onClick={() => onSelect(template)}
                  className={cn(
                    "w-full h-full p-4 rounded-lg transition-all duration-200",
                    "flex flex-col items-center justify-center gap-2",
                    "bg-muted/50 hover:bg-muted",
                    "border-2",
                    getBorderColor(),
                    isSelected && "ring-2 ring-offset-2 ring-offset-background ring-primary"
                  )}
                >
                  {/* Hours Badge */}
                  <div className={cn(
                    "text-2xl font-bold tracking-tight",
                    template.color
                  )}>
                    {template.hours}h
                  </div>
                  
                  {/* Name */}
                  <div className="text-sm font-medium text-foreground">
                    {template.name}
                  </div>
                  
                  {/* Time Range */}
                  <div className={cn(
                    "flex items-center gap-1.5 px-2 py-1 rounded-md",
                    "bg-background/80 border border-border"
                  )}>
                    <Clock className="h-3 w-3 text-muted-foreground" />
                    <span className="text-xs font-medium text-foreground">
                      {template.start} - {template.end}
                    </span>
                  </div>
                </button>
                
                {/* Edit Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingTemplate(template);
                  }}
                  className={cn(
                    "absolute -top-1.5 -right-1.5 p-1.5 rounded-full",
                    "bg-muted border border-border shadow-sm",
                    "opacity-0 group-hover:opacity-100 transition-opacity duration-200",
                    "hover:bg-accent"
                  )}
                  title="Zeiten bearbeiten"
                >
                  <Settings2 className="h-3 w-3 text-muted-foreground" />
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      {editingTemplate && (
        <ShiftTemplateEditor
          open={!!editingTemplate}
          onOpenChange={(open) => !open && setEditingTemplate(null)}
          template={editingTemplate}
          onSave={onTemplateUpdate}
        />
      )}
    </>
  );
}
