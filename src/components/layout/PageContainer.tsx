import { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { BaseComponentProps } from '@/types';

interface PageContainerProps extends BaseComponentProps {
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  padding?: boolean;
}

export function PageContainer({ 
  maxWidth = 'full',
  padding = true,
  className,
  children,
  ...props 
}: PageContainerProps) {
  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md', 
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    full: 'max-w-full'
  };

  return (
    <div 
      className={cn(
        'mx-auto w-full space-y-6',
        maxWidthClasses[maxWidth],
        padding && 'p-6',
        className
      )} 
      {...props}
    >
      {children}
    </div>
  );
}