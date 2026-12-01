import { Plus, Trash2 } from 'lucide-react';
import { SENIORITY_LEVELS, type JobTitleConfig } from '@workos/core';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MultiSelect, type DropdownOption } from '@/components/ui/dropdown';

const SENIORITY_OPTIONS: DropdownOption<(typeof SENIORITY_LEVELS)[number]>[] = SENIORITY_LEVELS
  .filter((level) => level !== 'unspecified')
  .map((level) => ({ value: level, label: level }));

export function JobTitlesEditor({
  jobTitles,
  onChange,
  emptyHint = 'Add at least one job title. Each title is a scrape keyword matched against listing titles.',
}: {
  jobTitles: JobTitleConfig[];
  onChange: (next: JobTitleConfig[]) => void;
  emptyHint?: string;
}) {
  const update = (index: number, patch: Partial<JobTitleConfig>) => {
    onChange(jobTitles.map((item, current) => (current === index ? { ...item, ...patch } : item)));
  };

  const add = () => {
    onChange([...jobTitles, { keyword: '', seniority: [] }]);
  };

  const remove = (index: number) => {
    onChange(jobTitles.filter((_, current) => current !== index));
  };

  return (
    <div className="space-y-2">
      {jobTitles.length === 0 ? <p className="text-xs text-muted">{emptyHint}</p> : null}

      {jobTitles.map((item, index) => (
        <div key={`job-title-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 rounded-card border border-border bg-surface-2 p-2 sm:grid-cols-[minmax(0,1fr)_190px_auto] sm:gap-2 sm:p-2.5">
          <Input
            value={item.keyword}
            onChange={(event) => update(index, { keyword: event.target.value })}
            placeholder="e.g. Backend Engineer"
            maxLength={80}
            aria-label={`Job title ${index + 1}`}
            className="order-1 h-8"
          />
          <MultiSelect
            values={item.seniority}
            options={SENIORITY_OPTIONS}
            onChange={(seniority) => update(index, { seniority })}
            placeholder="Any seniority"
            ariaLabel={`Seniority for job title ${index + 1}`}
            className="order-3 col-span-2 [&>button]:h-8 sm:order-2 sm:col-span-1"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => remove(index)}
            aria-label={`Remove job title ${index + 1}`}
            className="order-2 h-8 w-8 px-0 sm:order-3"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}

      <Button type="button" variant="secondary" size="sm" onClick={add}>
        <Plus className="h-3.5 w-3.5" aria-hidden />
        Add job title
      </Button>
    </div>
  );
}
