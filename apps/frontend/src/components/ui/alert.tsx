import * as React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'error' | 'success' | 'info';
}

export function Alert({ variant = 'info', className, children, ...props }: AlertProps) {
  const styles = {
    error: 'border-red-200 bg-red-50/90 text-red-900',
    success: 'border-emerald-200 bg-emerald-50/90 text-emerald-900',
    info: 'border-brand-forest/20 bg-brand-sand/70 text-brand-forest',
  }[variant];

  const Icon = variant === 'error' ? AlertCircle : variant === 'success' ? CheckCircle2 : Info;

  return (
    <div
      role="alert"
      className={cn('flex items-start gap-2.5 rounded-md border px-4 py-3 text-sm', styles, className)}
      {...props}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1 leading-relaxed">{children}</div>
    </div>
  );
}
