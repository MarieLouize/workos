import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { jobTitlesForDirection, type DirectionConfig } from '@workos/core';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { KeywordChips, ToggleRow } from './keyword-chips';
import { JobTitlesEditor } from './job-titles-editor';
import { keyFromLabel } from '../config-utils';

export function DirectionEditor({
  directions,
  onChange,
}: {
  directions: DirectionConfig[];
  onChange: (next: DirectionConfig[]) => void;
}) {
  const update = (index: number, patch: Partial<DirectionConfig>) => {
    onChange(directions.map((direction, current) => (current === index ? { ...direction, ...patch } : direction)));
  };

  const move = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    if (target < 0 || target >= directions.length) return;
    const next = [...directions];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    onChange(next);
  };

  const add = () => {
    const existing = directions.map((direction) => direction.key);
    const key = keyFromLabel('new direction', existing);
    onChange([
      ...directions,
      {
        key,
        label: 'New direction',
        enabled: true,
        titleKeywords: [],
        jobTitles: [],
        matchAllTitles: false,
        bodyKeywords: [],
        excludeKeywords: [],
        minScore: 2,
      },
    ]);
  };

  const remove = (index: number) => {
    if (directions.length <= 1) return;
    onChange(directions.filter((_, current) => current !== index));
  };

  return (
    <div className="space-y-3">
      {directions.map((direction, index) => (
        <Card key={direction.key} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted">
                {direction.key}
              </span>
              <span className="text-xs text-muted">#{index + 1}</span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={`Move ${direction.label} up`}
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => move(index, 1)}
                disabled={index === directions.length - 1}
                aria-label={`Move ${direction.label} down`}
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(index)}
                disabled={directions.length <= 1}
                aria-label={`Remove ${direction.label}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_110px]">
            <FormField label="Label" htmlFor={`direction-label-${index}`}>
              <Input
                id={`direction-label-${index}`}
                value={direction.label}
                maxLength={80}
                onChange={(event) => update(index, { label: event.target.value })}
              />
            </FormField>
            <FormField label="Min score" htmlFor={`direction-min-${index}`} hint="1–50">
              <Input
                id={`direction-min-${index}`}
                type="number"
                min={1}
                max={50}
                value={direction.minScore}
                onChange={(event) => update(index, { minScore: Number(event.target.value) })}
              />
            </FormField>
          </div>

          <div className="mt-1">
            <ToggleRow
              id={`direction-enabled-${index}`}
              label="Enabled"
              description="Disabled directions stay in the profile but do not classify jobs."
              checked={direction.enabled}
              onChange={(checked) => update(index, { enabled: checked })}
            />
          </div>

          <div className="mt-3 space-y-3">
            <FormField
              label="Job titles"
              htmlFor={`direction-title-${index}`}
              hint="Scrape keywords matched against listing titles. Each job title can have its own seniority filter."
            >
              <JobTitlesEditor
                jobTitles={jobTitlesForDirection(direction)}
                onChange={(jobTitles) => {
                  update(index, {
                    jobTitles,
                    titleKeywords: jobTitles.map((item) => item.keyword.trim()).filter(Boolean),
                  });
                }}
              />
            </FormField>
            <FormField label="Body keywords" htmlFor={`direction-body-${index}`} hint="Weighted 1×; require enough signal to pass min score.">
              <KeywordChips
                id={`direction-body-${index}`}
                values={direction.bodyKeywords}
                onChange={(values) => update(index, { bodyKeywords: values })}
                placeholder="e.g. renewals, qbr"
              />
            </FormField>
            <FormField label="Exclude keywords" htmlFor={`direction-exclude-${index}`} hint="Hard reject for this direction, with the reason shown.">
              <KeywordChips
                id={`direction-exclude-${index}`}
                values={direction.excludeKeywords}
                onChange={(values) => update(index, { excludeKeywords: values })}
                placeholder="e.g. commission only"
                tone="danger"
              />
            </FormField>
          </div>
        </Card>
      ))}

      <Button type="button" variant="secondary" size="sm" onClick={add}>
        <Plus className="h-3.5 w-3.5" aria-hidden />
        Add direction
      </Button>
    </div>
  );
}
