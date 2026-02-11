import { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { BaseComponentProps } from '@/types';

interface PageHeaderProps extends BaseComponentProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({ 
  title, 
  description, 
  actions,
  className,
  ...props 
}: PageHeaderProps) {
  return (
    <div className={cn('flex items-center justify-between pb-4 border-b', className)} {...props}>
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && (
          <p className="text-muted-foreground">{description}</p>
        )}
      </div>
      
      {actions && (
        <div className="flex items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}