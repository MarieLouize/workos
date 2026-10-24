import { Plus, Trash2 } from 'lucide-react';
import type { SourceConfig } from '@workos/core';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { KeywordChips, ToggleRow } from './keyword-chips';
import { SOURCE_TYPES, defaultSource } from '../config-utils';

export function SourcesEditor({
  sources,
  onChange,
}: {
  sources: SourceConfig[];
  onChange: (next: SourceConfig[]) => void;
}) {
  const update = (index: number, patch: Partial<SourceConfig>) => {
    onChange(sources.map((source, current) => (current === index ? { ...source, ...patch } : source)));
  };

  const add = () => {
    const used = new Set(sources.map((source) => source.type));
    const nextType = SOURCE_TYPES.find((type) => !used.has(type)) ?? 'greenhouse';
    onChange([...sources, defaultSource(nextType)]);
  };

  return (
    <div className="space-y-3">
      {sources.length === 0 ? (
        <Card className="border-dashed p-4 text-sm text-muted">
          No sources configured. Add one to choose where future scrape runs look.
        </Card>
      ) : null}

      {sources.map((source, index) => (
        <Card key={`${source.type}-${index}`} className="p-4">
          <div className="flex items-end gap-2">
            <FormField label="Source type" htmlFor={`source-type-${index}`} className="flex-1">
              <Select
                id={`source-type-${index}`}
                value={source.type}
                onChange={(event) =>
                  update(index, { type: event.target.value, companies: [], config: {} })
                }
              >
                {SOURCE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </FormField>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Remove ${source.type} source`}
              onClick={() => onChange(sources.filter((_, current) => current !== index))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>

          <div className="mt-3">
            <ToggleRow
              id={`source-enabled-${index}`}
              label="Enabled"
              checked={source.enabled}
              onChange={(checked) => update(index, { enabled: checked })}
            />
          </div>

          {source.type === 'hackernews' ? (
            <div className="mt-3">
              <FormField
                label="Thread ID (optional)"
                htmlFor={`source-thread-${index}`}
                hint="Leave blank to use the latest 'Ask HN: Who is hiring' thread."
              >
                <Input
                  id={`source-thread-${index}`}
                  value={typeof source.config.threadId === 'string' ? source.config.threadId : ''}
                  onChange={(event) =>
                    update(index, {
                      config: { ...source.config, threadId: event.target.value || undefined },
                    })
                  }
                  placeholder="e.g. 41234567"
                />
              </FormField>
            </div>
          ) : (
            <div className="mt-3">
              <FormField
                label={source.type === 'rss' ? 'Feed URLs' : 'Companies / boards'}
                htmlFor={`source-companies-${index}`}
                hint={
                  source.type === 'rss'
                    ? 'RSS or Atom feed URLs. Private networks are blocked.'
                    : 'ATS board slugs, one per chip.'
                }
              >
                <KeywordChips
                  id={`source-companies-${index}`}
                  values={source.companies}
                  onChange={(companies) => update(index, { companies })}
                  placeholder={source.type === 'rss' ? 'https://example.com/jobs.xml' : 'e.g. gitlab, vercel'}
                />
              </FormField>
            </div>
          )}
        </Card>
      ))}

      <Button type="button" variant="secondary" size="sm" onClick={add}>
        <Plus className="h-3.5 w-3.5" aria-hidden />
        Add source
      </Button>
    </div>
  );
}
