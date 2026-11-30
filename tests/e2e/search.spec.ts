import { expect, test } from '@playwright/test';
import { LESSON, WIDTHS, expectFits, hydrated, watchConsole } from './helpers';

test.describe('search palette', () => {
  test('opens with / and finds a lesson; Enter navigates', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('/');
    await hydrated(page);
    await page.keyboard.press('/');
    const palette = page.getByTestId('search-palette');
    await expect(palette).toBeVisible();
    const input = page.getByTestId('search-input');
    await expect(input).toBeFocused();
    await input.fill('RÉCORDS');
    const first = palette.getByRole('option').first();
    await expect(first).toContainText('Records');
    await expect(first.locator('mark').first()).toHaveText(/records/i);
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${LESSON}$`));
    await expect(palette).toBeHidden();
    expect(problems).toEqual([]);
  });

  test('opens with Cmd/Ctrl+K, arrows move, Esc closes, recent lessons when empty', async ({ page }) => {
    await page.goto(LESSON);
    await hydrated(page);
    await page.goto('/');
    await hydrated(page);
    await page.keyboard.press('ControlOrMeta+k');
    const palette = page.getByTestId('search-palette');
    await expect(palette).toBeVisible();
    await expect(palette.getByText('Recent lessons')).toBeVisible();
    await expect(palette.getByRole('option').first()).toContainText('Records');

    await page.getByTestId('search-input').fill('compact constructor');
    const options = palette.getByRole('option');
    await expect(options.first()).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowUp');
    await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
    await page.getByTestId('search-button').click();
    await expect(palette).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    await expect(palette).toBeHidden();
  });

  test('finds sections, interview questions and glossary terms', async ({ page }) => {
    await page.goto('/');
    await hydrated(page);
    await page.keyboard.press('/');
    await page.getByTestId('search-input').fill('jpa entity record');
    await expect(
      page.getByTestId('search-palette').getByRole('group', { name: 'Interview questions' }),
    ).toBeVisible();
    await page.getByTestId('search-input').fill('compact constructor');
    await expect(page.getByTestId('search-palette').getByRole('group', { name: 'Glossary' })).toBeVisible();
    await page.getByTestId('search-input').fill('zzzzqqq');
    await expect(page.getByTestId('search-palette').getByText(/Nothing matches/)).toBeVisible();
  });

  for (const w of WIDTHS) {
    test(`fits at ${w.width}px`, async ({ page }) => {
      await page.setViewportSize({ width: w.width, height: w.height });
      await page.goto(LESSON);
      await hydrated(page);
      await page.keyboard.press('/');
      await page.getByTestId('search-input').fill('spring');
      await expect(page.getByTestId('search-palette').getByRole('option').first()).toBeVisible();
      await expectFits(page, '[data-testid="search-palette"]');
    });
  }
});
