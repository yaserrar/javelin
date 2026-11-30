import { expect, test } from '@playwright/test';
import { hydrated, watchConsole } from './helpers';

test.describe('interview bank', () => {
  test('search, highlight, filters, answers, side list', async ({ page }) => {
    const problems = watchConsole(page);
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/interview/');
    await hydrated(page);
    const results = page.getByTestId('lookup-results').locator('[data-item]');
    const total = await results.count();
    expect(total).toBeGreaterThan(2);
    await expect(page.getByTestId('side-index').getByRole('link')).toHaveCount(total);

    // `/` focuses the page search (not the palette); matching ignores case and accents.
    await page.keyboard.press('/');
    const input = page.locator('[data-lookup-input]');
    await expect(input).toBeFocused();
    await expect(page.getByTestId('search-palette')).toHaveCount(0);
    await input.fill('IMMUTABLE');
    await expect(results.filter({ hasText: 'Are records immutable?' })).toHaveCount(1);
    await expect(results.first().locator('h2 mark').first()).toHaveText(/immutable/i);
    expect(await results.count()).toBeLessThan(total);

    // Enter jumps to the first match.
    await page.keyboard.press('Enter');
    await expect(results.first()).toBeInViewport();

    // Answers: one, then all.
    const toggle = results.first().getByRole('button', { name: /answer/ });
    const wasOpen = (await toggle.getAttribute('aria-expanded')) === 'true';
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', wasOpen ? 'false' : 'true');

    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('');
    await expect(results).toHaveCount(total);

    await page.getByTestId('show-all-answers').click();
    await expect(page.locator('[data-answer]:visible')).toHaveCount(total);
    await page.getByTestId('show-all-answers').click();
    await expect(page.locator('[data-answer]:visible')).toHaveCount(0);

    // Filters by track, then by module.
    await page.getByRole('group', { name: 'Filter by track' }).getByRole('button', { name: /^Java/ }).click();
    const javaCount = await results.count();
    expect(javaCount).toBeLessThanOrEqual(total);
    for (const t of await results.locator('p').first().allTextContents()) expect(t).toContain('Java');
    const moduleSelect = page.getByLabel('Filter by module');
    if (await moduleSelect.count()) {
      await moduleSelect.selectOption({ label: 'Object-oriented Java' });
      await expect(results.first()).toContainText('Object-oriented Java');
    }

    // Each item links back to its lesson section.
    await expect(results.first().getByRole('link', { name: /From/ })).toHaveAttribute(
      'href',
      /\/java\/[a-z0-9-]+\/#interview-\d+$/,
    );

    // Side list jumps to an item.
    const third = page.getByTestId('side-index').getByRole('link').nth(2);
    if (await third.count()) {
      await third.click();
      await expect(third).toHaveAttribute('aria-current', 'true');
    }
    expect(problems).toEqual([]);
  });
});

test.describe('glossary', () => {
  test('search, highlight, filters, links to lessons', async ({ page }) => {
    await page.goto('/glossary/');
    await hydrated(page);
    const results = page.getByTestId('lookup-results').locator('[data-item]');
    const total = await results.count();
    expect(total).toBeGreaterThan(1);
    await page.keyboard.press('/');
    await page.keyboard.type('compact');
    await expect(results.first().locator('dt')).toHaveText('Compact constructor');
    await expect(results.first().locator('dt mark')).toHaveText(/compact/i);
    await expect(results.first().getByRole('link').last()).toHaveAttribute('href', '/java/records/');

    await page.locator('[data-lookup-input]').fill('');
    await page.getByRole('group', { name: 'Filter by track' }).getByRole('button', { name: /^Java/ }).click();
    expect(await results.count()).toBeLessThanOrEqual(total);

    await page.locator('[data-lookup-input]').fill('qqqzzz');
    await expect(page.getByText(/Nothing matches/)).toBeVisible();
    await page.getByRole('button', { name: 'Clear the search' }).click();
    await expect(page.locator('[data-lookup-input]')).toHaveValue('');
  });

  test('a lesson term links to its glossary entry', async ({ page }) => {
    await page.goto('/java/records/');
    await page.getByRole('link', { name: 'Compact constructor', exact: true }).click();
    await expect(page).toHaveURL(/\/glossary\/#compact-constructor$/);
    await expect(page.locator('#compact-constructor')).toBeInViewport();
  });
});
