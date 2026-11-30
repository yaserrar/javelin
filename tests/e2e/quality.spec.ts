// No sideways page scroll at 1280 / 768 / 375 in both themes, and axe (WCAG 2.2 AA) clean.
import { expect, test } from '@playwright/test';
import {
  PAGES,
  THEMES,
  WIDTHS,
  expectAxeClean,
  expectNoHorizontalOverflow,
  hydrated,
  setTheme,
  watchConsole,
} from './helpers';

for (const theme of THEMES) {
  for (const path of PAGES) {
    test(`${path} · ${theme}: no horizontal overflow, no console errors`, async ({ page }) => {
      const problems = watchConsole(page);
      await setTheme(page, theme);
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w.width, height: w.height });
        await page.goto(path);
        await hydrated(page);
        await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /light/);
        await expectNoHorizontalOverflow(page);
      }
      expect(problems).toEqual([]);
    });

    test(`${path} · ${theme}: axe clean`, async ({ page }) => {
      await setTheme(page, theme);
      for (const w of [WIDTHS[0], WIDTHS[2]]) {
        await page.setViewportSize({ width: w.width, height: w.height });
        await page.goto(path);
        await hydrated(page);
        // Open disclosures so their content is checked too.
        if (path === '/java/records/') {
          for (const b of await page.getByTestId('interview-corner').getByRole('button').all())
            await b.click();
        }
        if (path === '/interview/') await page.getByTestId('show-all-answers').click();
        await expectAxeClean(page);
      }
    });
  }
}

test('search palette and drawer are axe clean', async ({ page }) => {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto('/java/records/');
    await hydrated(page);
    await page.getByTestId('nav-open').click();
    await expect(page.getByTestId('nav-drawer')).toBeVisible();
    await expectAxeClean(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('/');
    await page.getByTestId('search-input').fill('bean');
    await expectAxeClean(page);
    await page.keyboard.press('Escape');
  }
});
