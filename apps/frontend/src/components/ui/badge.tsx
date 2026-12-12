import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-brand-forest/20 bg-brand-forest/10 text-brand-forest',
        earth: 'border-brand-earth/25 bg-brand-earth/10 text-brand-earth',
        ochre: 'border-brand-ochre/30 bg-brand-ochre/15 text-amber-900',
        success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        danger: 'border-red-200 bg-red-50 text-red-800',
        muted: 'border-brand-forest/15 bg-brand-sand/70 text-brand-ink/75',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
