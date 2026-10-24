import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

const icons = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: XCircle };
const classes = {
  info: 'border-info/30 bg-info/10 text-fg',
  success: 'border-success/30 bg-success/10 text-fg',
  warning: 'border-warning/30 bg-warning/10 text-fg',
  danger: 'border-danger/30 bg-danger/10 text-fg',
};

export function InlineAlert({ tone = 'info', title, children, className }: {
  tone?: keyof typeof icons;
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const Icon = icons[tone];
  return (
    <div className={cn('flex gap-3 rounded-card border p-3', classes[tone], className)} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 text-sm">
        {title ? <div className="font-medium">{title}</div> : null}
        {children ? <div className="text-muted">{children}</div> : null}
      </div>
    </div>
  );
}
