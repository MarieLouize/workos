import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function PhasePage({
  title,
  description,
  phase,
  icon: Icon,
  items,
  primary,
}: {
  title: string;
  description: string;
  phase: string;
  icon: LucideIcon;
  items: string[];
  primary?: { label: string; to: string };
}) {
  return (
    <PageContainer>
      <PageHeader
        title={title}
        description={description}
        meta={<Badge tone="warning">{phase}</Badge>}
      />

      <Card className="p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-accent">
            <Icon className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Construction className="h-4 w-4 text-warning" aria-hidden />
              Scaffolded, not shipped
            </div>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              The route, data model, and permissions exist. The interactive surface is scheduled for a
              later phase so the foundation stays honest.
            </p>

            <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {items.map((item) => (
                <li key={item} className="rounded-card border border-border p-3 text-muted">
                  {item}
                </li>
              ))}
            </ul>

            {primary ? (
              <Button asChild variant="secondary" size="sm" className="mt-4">
                <Link to={primary.to}>
                  {primary.label}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </Card>
    </PageContainer>
  );
}
