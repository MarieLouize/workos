import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

function useOutsideClose(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return ref;
}

export function SingleSelect<T extends string>({
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  disabled,
  ariaLabel,
  className,
}: {
  value: T | null;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const ref = useOutsideClose(open, () => setOpen(false));
  const selected = options.find((option) => option.value === value);

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        className="flex h-9 w-full items-center justify-between gap-2 rounded-input border border-border bg-surface-2 px-3 text-left text-sm text-fg focus-visible:border-accent focus-visible:outline-none disabled:opacity-50"
        onClick={() => setOpen((current) => !current)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
      >
        <span className={cn('truncate', !selected && 'text-muted')}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open ? (
        <div
          id={listId}
          role="listbox"
          className="absolute z-[60] mt-1 max-h-72 w-full overflow-y-auto rounded-card border border-border bg-surface p-1 shadow-lift"
        >
          {options.map((option) => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                className={cn(
                  'flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-surface-2',
                  active ? 'text-fg' : 'text-muted',
                )}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <Check className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', active ? 'text-accent' : 'invisible')} aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate">{option.label}</span>
                  {option.description ? <span className="mt-0.5 block text-xs text-muted">{option.description}</span> : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function MultiSelect<T extends string>({
  values,
  options,
  onChange,
  placeholder = 'Select options',
  disabled,
  ariaLabel,
  className,
}: {
  values: T[];
  options: DropdownOption<T>[];
  onChange: (values: T[]) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const ref = useOutsideClose(open, () => setOpen(false));
  const selectedLabels = options.filter((option) => values.includes(option.value)).map((option) => option.label);
  const summary =
    selectedLabels.length === 0
      ? placeholder
      : selectedLabels.length <= 2
        ? selectedLabels.join(', ')
        : `${selectedLabels.slice(0, 2).join(', ')} +${selectedLabels.length - 2}`;

  const toggle = (option: T) => {
    onChange(values.includes(option) ? values.filter((value) => value !== option) : [...values, option]);
  };

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        className="flex h-9 w-full items-center justify-between gap-2 rounded-input border border-border bg-surface-2 px-3 text-left text-sm text-fg focus-visible:border-accent focus-visible:outline-none disabled:opacity-50"
        onClick={() => setOpen((current) => !current)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
      >
        <span className={cn('truncate', values.length === 0 && 'text-muted')}>{summary}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          className="absolute z-[60] mt-1 max-h-72 w-full overflow-y-auto rounded-card border border-border bg-surface p-1 shadow-lift"
        >
          {options.map((option) => {
            const active = values.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                className="flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                onClick={() => toggle(option.value)}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border',
                    active ? 'border-accent bg-accent text-[var(--accent-contrast)]' : 'border-border bg-surface-2',
                  )}
                  aria-hidden
                >
                  {active ? <Check className="h-2.5 w-2.5" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{option.label}</span>
                  {option.description ? <span className="mt-0.5 block text-xs text-muted">{option.description}</span> : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
