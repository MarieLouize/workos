import * as React from 'react';
import { cn } from '@/lib/cn';

export function FormField({ label, htmlFor, hint, error, required, children, className }: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const hintId = htmlFor ? `${htmlFor}-hint` : undefined;
  const errorId = htmlFor ? `${htmlFor}-error` : undefined;
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-muted">
        {label}{required ? <span className="ml-0.5 text-danger" aria-hidden>*</span> : null}
      </label>
      {children}
      {error ? <p id={errorId} className="text-xs text-danger" role="alert">{error}</p> : hint ? <p id={hintId} className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
