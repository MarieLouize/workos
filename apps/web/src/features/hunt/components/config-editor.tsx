import { useState } from 'react';
import { Clock, Compass, Database, MapPin, Scale, Tags } from 'lucide-react';
import {
  GEO_REGIONS,
  SENIORITY_LEVELS,
  type SearchProfileConfig,
} from '@workos/core';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { DirectionEditor } from './direction-editor';
import { KeywordChips, ToggleChips, ToggleRow } from './keyword-chips';
import { ScoringEditor } from './scoring-editor';
import { SourcesEditor } from './sources-editor';

const TABS = [
  { key: 'directions', label: 'Directions', icon: Compass },
  { key: 'locations', label: 'Locations', icon: MapPin },
  { key: 'keywords', label: 'Keywords', icon: Tags },
  { key: 'sources', label: 'Sources', icon: Database },
  { key: 'scoring', label: 'Scoring', icon: Scale },
  { key: 'schedule', label: 'Schedule', icon: Clock },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const SENIORITY_OPTIONS = SENIORITY_LEVELS.filter((level) => level !== 'unspecified');

export function ConfigEditor({
  draft,
  onChange,
}: {
  draft: SearchProfileConfig;
  onChange: (next: SearchProfileConfig) => void;
}) {
  const [tab, setTab] = useState<TabKey>('directions');

  const apply = (mutate: (next: SearchProfileConfig) => void) => {
    const next = structuredClone(draft);
    mutate(next);
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 rounded-input border border-border bg-surface-2 p-1">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                active ? 'bg-surface text-fg' : 'text-muted hover:text-fg',
              )}
              aria-pressed={active}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'directions' ? (
        <div className="space-y-4">
          <DirectionEditor
            directions={draft.directions}
            onChange={(directions) => apply((next) => { next.directions = directions; })}
          />

          <Card className="p-4">
            <h3 className="text-sm font-semibold">Seniority filter</h3>
            <p className="text-xs text-muted">
              Global fallback. A job title with its own seniority options overrides this filter; unstated seniority is treated as unknown.
            </p>
            <div className="mt-3 space-y-3">
              <FormField label="Include" hint="Fallback when a job title has no seniority options. Leave empty to allow every level.">
                <ToggleChips
                  options={SENIORITY_OPTIONS}
                  selected={draft.seniority.include.filter((level) => level !== 'unspecified')}
                  onChange={(include) => apply((next) => { next.seniority.include = include; })}
                  label="Included seniority levels"
                />
              </FormField>
              <FormField label="Exclude" hint="An excluded level is a hard reject.">
                <ToggleChips
                  options={SENIORITY_OPTIONS}
                  selected={draft.seniority.exclude.filter((level) => level !== 'unspecified')}
                  onChange={(exclude) => apply((next) => { next.seniority.exclude = exclude; })}
                  label="Excluded seniority levels"
                  tone="danger"
                />
              </FormField>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'locations' ? (
        <Card className="space-y-4 p-4">
          <div>
            <h3 className="text-sm font-semibold">Location rules</h3>
            <p className="text-xs text-muted">Geo classification is deterministic and shown on every preview.</p>
          </div>
          <ToggleRow
            id="remote-only"
            label="Remote only"
            description="Reject listings that are not remote."
            checked={draft.locations.remoteOnly}
            onChange={(checked) => apply((next) => { next.locations.remoteOnly = checked; })}
          />
          <ToggleRow
            id="exclude-onsite"
            label="Exclude onsite / hybrid"
            description="Reject listings that mention onsite or hybrid work."
            checked={draft.locations.excludeOnsite}
            onChange={(checked) => apply((next) => { next.locations.excludeOnsite = checked; })}
          />
          <FormField label="Allowed regions" hint="Worldwide matches everything outside a restricted listing.">
            <ToggleChips
              options={GEO_REGIONS}
              selected={draft.locations.regions}
              onChange={(regions) => apply((next) => { next.locations.regions = regions; })}
              label="Allowed regions"
            />
          </FormField>
          <FormField
            label="Timezone overlap (hours)"
            htmlFor="timezone-overlap"
            hint="Used in rationale later; not part of the deterministic classifier yet."
          >
            <Input
              id="timezone-overlap"
              type="number"
              min={0}
              max={24}
              value={draft.locations.timezoneOverlapHours}
              onChange={(event) =>
                apply((next) => {
                  next.locations.timezoneOverlapHours = Math.max(0, Math.min(24, Number(event.target.value) || 0));
                })
              }
              className="w-24"
            />
          </FormField>
        </Card>
      ) : null}

      {tab === 'keywords' ? (
        <Card className="space-y-4 p-4">
          <div>
            <h3 className="text-sm font-semibold">Profile keywords</h3>
            <p className="text-xs text-muted">These apply across every direction.</p>
          </div>
          <FormField label="Must include" htmlFor="keywords-must" hint="Any missing term becomes a hard reject.">
            <KeywordChips
              id="keywords-must"
              values={draft.keywords.must}
              onChange={(must) => apply((next) => { next.keywords.must = must; })}
              placeholder="e.g. remote"
            />
          </FormField>
          <FormField label="Nice to have" htmlFor="keywords-nice" hint="Used for rationale and future ranking.">
            <KeywordChips
              id="keywords-nice"
              values={draft.keywords.nice}
              onChange={(nice) => apply((next) => { next.keywords.nice = nice; })}
              placeholder="e.g. b2b saas"
            />
          </FormField>
          <FormField label="Never include" htmlFor="keywords-exclude" hint="Hard reject across all directions.">
            <KeywordChips
              id="keywords-exclude"
              values={draft.keywords.exclude}
              onChange={(exclude) => apply((next) => { next.keywords.exclude = exclude; })}
              placeholder="e.g. commission only"
              tone="danger"
            />
          </FormField>
        </Card>
      ) : null}

      {tab === 'sources' ? <SourcesEditor /> : null}

      {tab === 'scoring' ? (
        <ScoringEditor
          weights={draft.scoring}
          onChange={(scoring) => apply((next) => { next.scoring = scoring; })}
          filters={draft.filters}
          onFiltersChange={(filters) => apply((next) => { next.filters = filters; })}
        />
      ) : null}

      {tab === 'schedule' ? (
        <Card className="space-y-4 p-4">
          <div>
            <h3 className="text-sm font-semibold">Individual run schedule</h3>
            <p className="text-xs text-muted">
              Legacy per-profile scheduling. Scheduled syncs now run all active profiles from the Sync page;
              these fields are retained for compatibility.
            </p>
          </div>
          <FormField label="Cron" htmlFor="schedule-cron" hint="Standard five-field cron in the selected timezone.">
            <Input
              id="schedule-cron"
              value={draft.schedule.cron}
              onChange={(event) => apply((next) => { next.schedule.cron = event.target.value; })}
              className="font-mono"
            />
          </FormField>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['Daily 07:00', '0 7 * * *'],
              ['Weekdays 08:00', '0 8 * * 1-5'],
              ['Every 6 hours', '0 */6 * * *'],
              ['Weekly Monday', '0 7 * * 1'],
            ] as const).map(([label, cron]) => (
              <Button
                key={cron}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => apply((next) => { next.schedule.cron = cron; })}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Timezone" htmlFor="schedule-timezone">
              <Input
                id="schedule-timezone"
                value={draft.schedule.timezone}
                onChange={(event) => apply((next) => { next.schedule.timezone = event.target.value; })}
                placeholder="Africa/Lagos"
              />
            </FormField>
            <FormField label="Max results" htmlFor="schedule-max">
              <Input
                id="schedule-max"
                type="number"
                min={1}
                max={1000}
                value={draft.schedule.maxResults}
                onChange={(event) =>
                  apply((next) => {
                    next.schedule.maxResults = Math.max(1, Math.min(1000, Number(event.target.value) || 100));
                  })
                }
              />
            </FormField>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
