import { Database } from 'lucide-react';
import { SOURCE_CATALOG } from '@workos/core';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InlineAlert } from '@/components/ui/inline-alert';

export function SourcesEditor() {
  return (
    <div className="space-y-3">
      <InlineAlert tone="info" title="Managed by the backend">
        Sources and company boards are configured on the server. They apply to every search profile; users
        cannot add, remove, or edit them here.
      </InlineAlert>

      {SOURCE_CATALOG.map((source) => (
        <Card key={source.type} className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <Database className="mt-0.5 h-4 w-4 text-accent" aria-hidden />
              <div>
                <div className="text-sm font-semibold">{source.label}</div>
                <div className="text-xs text-muted">{source.description}</div>
              </div>
            </div>
            <Badge tone={source.enabled ? 'success' : 'neutral'}>
              {source.enabled ? 'enabled' : 'available, not enabled'}
            </Badge>
          </div>

          {source.companies && source.companies.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {source.companies.map((company) => (
                <span key={company} className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10px] text-muted">
                  {company}
                </span>
              ))}
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
