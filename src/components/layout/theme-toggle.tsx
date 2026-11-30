'use client';

import { useTheme } from 'next-themes';
import { Moon, Sun1 } from 'iconsax-react';
import { useHydrated } from '~/lib/progress';

/** Light ↔ dark. The default follows the system; the first click makes the choice explicit. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const dark = hydrated && resolvedTheme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={hydrated ? (dark ? 'Switch to light theme' : 'Switch to dark theme') : 'Toggle theme'}
      data-testid="theme-toggle"
      className="text-ink-2 hover:bg-sunken hover:text-ink inline-flex size-9 items-center justify-center rounded-sm transition-colors"
    >
      {/* Both icons are rendered and CSS picks one, so the server HTML is right before hydration. */}
      <Moon size={19} aria-hidden className="dark:hidden" />
      <Sun1 size={19} aria-hidden className="hidden dark:block" />
    </button>
  );
}
