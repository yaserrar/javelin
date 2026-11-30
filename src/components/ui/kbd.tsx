import { cn } from '~/lib/utils';

export function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn(
        'border-rule-strong bg-raised text-muted inline-flex h-5 min-w-5 items-center justify-center rounded-xs border px-1 font-sans text-[0.6875rem] leading-none font-medium shadow-[0_1px_0_var(--rule-strong)]',
        className,
      )}
      {...props}
    />
  );
}
