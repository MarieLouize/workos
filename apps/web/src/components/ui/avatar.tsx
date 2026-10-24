import * as AvatarPrimitive from '@radix-ui/react-avatar';
import { cn } from '@/lib/cn';

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name.replace(/^@/, '').slice(0, 2).toUpperCase();
  return (
    <AvatarPrimitive.Root className={cn('inline-flex h-7 w-7 shrink-0 select-none items-center justify-center overflow-hidden rounded-full border border-border bg-surface-2 text-[11px] font-semibold text-muted', className)}>
      <AvatarPrimitive.Fallback>{initials}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
