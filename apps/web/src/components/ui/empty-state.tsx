import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export function EmptyState({ icon: Icon, title, description, action, secondary, className }: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  secondary?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-card border border-dashed border-border bg-surface/40 px-6 py-12 text-center', className)}>
      {Icon ? (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-2 text-muted">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
      ) : null}
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-sm text-muted">{description}</p> : null}
      {(action || secondary) ? <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}{secondary}</div> : null}
    </div>
  );
}
