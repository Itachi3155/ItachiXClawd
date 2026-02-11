import { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { cn } from '@/lib/utils';
import { BaseComponentProps } from '@/types';

interface BaseFormProps extends BaseComponentProps {
  title?: string;
  description?: string;
  onSubmit: (e: React.FormEvent) => void;
  submitLabel?: string;
  submitDisabled?: boolean;
  loading?: boolean;
  footer?: ReactNode;
  variant?: 'card' | 'plain';
}

export function BaseForm({
  title,
  description,
  onSubmit,
  submitLabel = 'Speichern',
  submitDisabled = false,
  loading = false,
  footer,
  variant = 'card',
  className,
  children,
  ...props
}: BaseFormProps) {
  const FormContent = (
    <form onSubmit={onSubmit} className="space-y-6">
      {children}
      
      <div className="flex flex-col gap-3">
        <Button 
          type="submit" 
          disabled={submitDisabled || loading}
          className="w-full"
        >
          {loading ? (
            <LoadingSpinner size="sm" />
          ) : (
            submitLabel
          )}
        </Button>
        
        {footer}
      </div>
    </form>
  );

  if (variant === 'plain') {
    return (
      <div className={cn('w-full max-w-md mx-auto', className)} {...props}>
        {title && (
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold">{title}</h2>
            {description && (
              <p className="text-muted-foreground mt-2">{description}</p>
            )}
          </div>
        )}
        {FormContent}
      </div>
    );
  }

  return (
    <Card className={cn('w-full max-w-md mx-auto', className)} {...props}>
      {title && (
        <CardHeader className="text-center">
          <CardTitle>{title}</CardTitle>
          {description && (
            <p className="text-muted-foreground">{description}</p>
          )}
        </CardHeader>
      )}
      <CardContent>
        {FormContent}
      </CardContent>
    </Card>
  );
}