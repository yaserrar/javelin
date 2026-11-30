'use client';

// Radix Dialog with the layout rules every overlay in this app follows: content never wider than
// the viewport minus a gutter, a single minmax(0,1fr) column so long content can't push it
// sideways, its own vertical scroll when tall.
import * as React from 'react';
import { Dialog as D } from 'radix-ui';
import { CloseCircle } from 'iconsax-react';
import { cn } from '~/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
export const DialogTitle = D.Title;
export const DialogDescription = D.Description;

export function DialogOverlay({ className, ...props }: React.ComponentProps<typeof D.Overlay>) {
  return (
    <D.Overlay
      className={cn(
        'bg-overlay data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50',
        className,
      )}
      {...props}
    />
  );
}

/** A panel sliding in from the left: the navigation drawer on tablets and phones. */
export function SheetContent({
  className,
  children,
  closeLabel = 'Close',
  ...props
}: React.ComponentProps<typeof D.Content> & { closeLabel?: string }) {
  return (
    <D.Portal>
      <DialogOverlay />
      <D.Content
        className={cn(
          'border-rule bg-paper shadow-pop data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left fixed inset-y-0 left-0 z-50 flex w-[min(22rem,calc(100%-3rem))] flex-col border-r outline-none data-[state=closed]:duration-200 data-[state=open]:duration-250',
          className,
        )}
        {...props}
      >
        {children}
        <D.Close
          className="text-muted hover:bg-sunken hover:text-ink absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-sm transition-colors"
          aria-label={closeLabel}
        >
          <CloseCircle size={20} aria-hidden />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}

export const DialogPortal = D.Portal;
export const DialogContentPrimitive = D.Content;
