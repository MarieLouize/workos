import { useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export function KeywordChips({
  values,
  onChange,
  placeholder = 'Add keyword and press Enter',
  tone = 'default',
  id,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  tone?: 'default' | 'danger';
  id?: string;
}) {
  const [input, setInput] = useState('');

  const add = (raw: string) => {
    const candidates = raw
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (candidates.length === 0) return;

    const next = [...values];
    for (const candidate of candidates) {
      if (candidate.length > 80) continue;
      if (!next.some((value) => value.toLowerCase() === candidate.toLowerCase())) {
        next.push(candidate);
      }
    }
    onChange(next);
    setInput('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add(input);
    }
    if (event.key === 'Backspace' && input === '' && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div
      className={cn(
        'flex min-h-10 flex-wrap items-center gap-1.5 rounded-input border bg-surface-2 px-2 py-1.5 focus-within:border-accent',
        tone === 'danger' ? 'border-danger/40' : 'border-border',
      )}
    >
      {values.map((value) => (
        <span
          key={value}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]',
            tone === 'danger'
              ? 'border-danger/30 bg-danger/10 text-danger'
              : 'border-border bg-surface text-fg',
          )}
        >
          {value}
          <button
            type="button"
            className="text-muted hover:text-fg"
            aria-label={`Remove ${value}`}
            onClick={() => onChange(values.filter((item) => item !== value))}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={input}
        onChange={(event) => setInput(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => add(input)}
        placeholder={values.length === 0 ? placeholder : ''}
        className="min-w-[120px] flex-1 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-muted"
        aria-label={placeholder}
      />
    </div>
  );
}

export function ToggleChips<T extends string>({
  options,
  selected,
  onChange,
  label,
  tone = 'accent',
}: {
  options: readonly T[];
  selected: T[];
  onChange: (next: T[]) => void;
  label: string;
  tone?: 'accent' | 'danger';
}) {
  const toggle = (option: T) => {
    onChange(
      selected.includes(option)
        ? selected.filter((value) => value !== option)
        : [...selected, option],
    );
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((option) => {
        const active = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(option)}
            className={cn(
              'rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors',
              active
                ? tone === 'danger'
                  ? 'border-danger/40 bg-danger/10 text-danger'
                  : 'border-accent/40 bg-accent/10 text-accent'
                : 'border-border bg-surface-2 text-muted hover:text-fg',
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

export function ToggleRow({
  label,
  description,
  checked,
  onChange,
  id,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  id: string;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-3 rounded-card border border-border p-3">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {description ? <div className="mt-0.5 text-xs text-muted">{description}</div> : null}
      </div>
      <span className="relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="absolute inset-0 rounded-full border border-border bg-surface-2 transition-colors peer-checked:border-accent/50 peer-checked:bg-accent/20" />
        <span className="absolute left-0.5 h-4 w-4 rounded-full bg-muted transition-transform peer-checked:translate-x-4 peer-checked:bg-accent" />
      </span>
    </label>
  );
}
