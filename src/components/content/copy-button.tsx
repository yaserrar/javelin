'use client';

import { useEffect, useRef, useState } from 'react';
import { Copy, CopySuccess } from 'iconsax-react';
import { cn } from '~/lib/utils';

export function CopyButton({
  code,
  label = 'Copy code',
  iconOnly = false,
  className,
}: {
  code: string;
  label?: string;
  /** No visible "Copy" text (tight headers, e.g. compare panes). */
  iconOnly?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Older browsers or denied permission: fall back to a hidden textarea.
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } finally {
        ta.remove();
      }
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? 'Copied' : label}
      data-copied={copied || undefined}
      className={cn(
        'text-muted hover:bg-paper hover:text-ink data-copied:text-ok inline-flex h-7 items-center gap-1.5 rounded-sm px-1.5 text-xs transition-colors',
        className,
      )}
    >
      {copied ? <CopySuccess size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      <span aria-hidden className={iconOnly ? 'hidden' : 'hidden sm:inline'}>
        {copied ? 'Copied' : 'Copy'}
      </span>
      <span role="status" className="sr-only">
        {copied ? 'Code copied to the clipboard' : ''}
      </span>
    </button>
  );
}
