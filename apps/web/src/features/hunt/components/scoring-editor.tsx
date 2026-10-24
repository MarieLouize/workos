import type { ScoringWeights } from '@workos/core';
import { Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { normalizeWeights, totalWeight } from '../config-utils';

const LABELS: Record<keyof ScoringWeights, { label: string; hint: string }> = {
  title: { label: 'Title', hint: 'Direction confidence and target-title overlap' },
  skills: { label: 'Skills', hint: 'Overlap with verified context skills' },
  seniority: { label: 'Seniority', hint: 'Included, unspecified, or excluded level' },
  geo: { label: 'Geography', hint: 'Remote and region compatibility' },
  salary: { label: 'Salary', hint: 'Floor versus listing salary' },
  recency: { label: 'Recency', hint: 'Freshness of the posting' },
};

export function ScoringEditor({
  weights,
  onChange,
  filters,
  onFiltersChange,
}: {
  weights: ScoringWeights;
  onChange: (next: ScoringWeights) => void;
  filters: { minSalary: number | null; currency: string; maxAgeDays: number };
  onFiltersChange: (next: { minSalary: number | null; currency: string; maxAgeDays: number }) => void;
}) {
  const total = totalWeight(weights);

  const update = (key: keyof ScoringWeights, raw: string) => {
    const value = Math.max(0, Math.min(100, Number(raw) || 0));
    onChange({ ...weights, [key]: value });
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Weighted scoring</h3>
            <p className="text-xs text-muted">The six weights must total 100.</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={total === 100 ? 'success' : 'danger'}>total {total}</Badge>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onChange(normalizeWeights(weights))}
            >
              <Scale className="h-3.5 w-3.5" aria-hidden />
              Normalize
            </Button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {(Object.keys(LABELS) as (keyof ScoringWeights)[]).map((key) => (
            <div key={key}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium">{LABELS[key].label}</div>
                  <div className="text-[10px] text-muted">{LABELS[key].hint}</div>
                </div>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={weights[key]}
                  onChange={(event) => update(key, event.target.value)}
                  className="h-8 w-16 text-right tabular-nums"
                  aria-label={`${LABELS[key].label} weight`}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={weights[key]}
                onChange={(event) => update(key, event.target.value)}
                className="mt-1.5 w-full accent-[var(--accent)]"
                aria-label={`${LABELS[key].label} weight slider`}
              />
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold">Hard filters</h3>
        <p className="text-xs text-muted">Applied before the weighted score is shown.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <FormField label="Minimum salary" htmlFor="filter-salary" hint="Blank means no floor.">
            <Input
              id="filter-salary"
              type="number"
              min={0}
              value={filters.minSalary ?? ''}
              onChange={(event) =>
                onFiltersChange({
                  ...filters,
                  minSalary: event.target.value === '' ? null : Number(event.target.value),
                })
              }
              placeholder="e.g. 45000"
            />
          </FormField>
          <FormField label="Currency" htmlFor="filter-currency">
            <Select
              id="filter-currency"
              value={filters.currency}
              onChange={(event) => onFiltersChange({ ...filters, currency: event.target.value })}
            >
              {['USD', 'EUR', 'GBP', 'NGN', 'CAD'].map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Max age (days)" htmlFor="filter-age">
            <Input
              id="filter-age"
              type="number"
              min={1}
              max={365}
              value={filters.maxAgeDays}
              onChange={(event) =>
                onFiltersChange({ ...filters, maxAgeDays: Number(event.target.value) || 45 })
              }
            />
          </FormField>
        </div>
      </Card>
    </div>
  );
}
