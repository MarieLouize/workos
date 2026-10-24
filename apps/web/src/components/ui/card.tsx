import * as React from 'react';
import { cn } from '@/lib/cn';

export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }>(
  ({ className, interactive, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'rounded-card border border-border bg-surface',
        interactive && 'cursor-pointer transition-colors hover:border-muted/40 hover:bg-surface-2/40 focus-within:border-accent/50',
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = 'Card';
