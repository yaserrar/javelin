import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const LESSON = '/java/records/';
export const PAGES = ['/', '/java/', LESSON, '/interview/', '/glossary/'] as const;
export const THEMES = ['light', 'dark'] as const;
export const WIDTHS = [
  { name: 'desktop', width: 1280, height: 860 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'phone', width: 375, height: 740 },
] as const;

/** Collects console errors, page errors and hydration warnings. */
export function watchConsole(page: Page) {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || (msg.type() === 'warning' && /hydrat/i.test(msg.text())))
      problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  return problems;
}

export async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem('theme', t);
    } catch {}
  }, theme);
  await page.emulateMedia({ colorScheme: theme });
}

export async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, 'horizontal page overflow').toBeLessThanOrEqual(clientWidth);
}

/** An overlay fits the viewport and doesn't scroll sideways. */
export async function expectFits(page: Page, selector: string) {
  const box = await page.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const sideways = [el, ...el.querySelectorAll('*')].some(
      (e) =>
        e.scrollWidth > e.clientWidth + 1 &&
        /^(auto|scroll)$/.test(getComputedStyle(e).overflowX) &&
        !e.closest('.scroll-x'),
    );
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      vw: innerWidth,
      vh: innerHeight,
      sideways,
    };
  });
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(box.vw);
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.bottom).toBeLessThanOrEqual(box.vh);
  expect(box.sideways, 'an element inside the overlay scrolls sideways').toBe(false);
}

export async function expectAxeClean(page: Page) {
  // @axe-core/playwright types its own playwright-core copy: same runtime object.
  const results = await new AxeBuilder({
    page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'],
  })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = results.violations.map(
    (v) =>
      `${v.id}: ${v.nodes
        .map((n) => n.target.join(' '))
        .slice(0, 4)
        .join(' | ')}`,
  );
  expect(summary).toEqual([]);
}

/** Waits until client components have hydrated (the theme toggle gets its real label). */
export async function hydrated(page: Page) {
  await expect(page.getByTestId('theme-toggle')).not.toHaveAttribute('aria-label', 'Toggle theme');
}
