import { cn } from '@/lib/cn';

export function Stat({ label, value, hint, tone = 'default', className }: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  className?: string;
}) {
  const toneClass = tone === 'success' ? 'text-success' : tone === 'warning' ? 'text-warning' : tone === 'danger' ? 'text-danger' : 'text-fg';
  return (
    <div className={cn('rounded-card border border-border bg-surface-2/50 p-3', className)}>
      <div className={cn('text-xl font-semibold tabular-nums', toneClass)}>{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
      {hint ? <div className="mt-1 text-[11px] text-muted">{hint}</div> : null}
    </div>
  );
}
