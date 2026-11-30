import { expect, test } from '@playwright/test';
import { LESSON, hydrated, watchConsole } from './helpers';

test.describe('navigation', () => {
  test('sidebar shows tracks, highlights the current lesson and collapses modules', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto(LESSON);
    await hydrated(page);
    const sidebar = page.getByTestId('sidebar');
    const current = sidebar.locator('a[aria-current="page"]');
    await expect(current).toHaveText(/Records/);
    await expect(current).toBeInViewport();

    const oop = sidebar.getByRole('button', { name: /Object-oriented Java/ });
    await expect(oop).toHaveAttribute('aria-expanded', 'true');
    await oop.click();
    await expect(oop).toHaveAttribute('aria-expanded', 'false');
    await expect(current).toBeHidden();
    await oop.click();
    await expect(current).toBeVisible();

    // Lessons still being written are listed but not linked.
    const pending = sidebar.locator('[data-pending]');
    if (await pending.count()) await expect(pending.first()).not.toHaveAttribute('href');

    // Navigating from the sidebar.
    await sidebar.getByRole('button', { name: /Getting started/ }).click();
    const other = sidebar.locator('ul[id] a').filter({ hasText: /JDK/ }).first();
    const href = await other.getAttribute('href');
    await other.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByTestId('sidebar').locator('a[aria-current="page"]')).toHaveAttribute(
      'href',
      href!,
    );
    expect(problems).toEqual([]);
  });

  test('previous / next links and the j k ← → shortcuts', async ({ page }) => {
    await page.goto(LESSON);
    await hydrated(page);
    const next = await page.getByTestId('next-lesson').getAttribute('href');
    const prev = await page.getByTestId('prev-lesson').getAttribute('href');
    expect(next).toBeTruthy();
    expect(prev).toBeTruthy();

    await page.keyboard.press('j');
    await expect(page).toHaveURL(new RegExp(`${next}$`));
    await hydrated(page);
    await page.keyboard.press('k');
    await expect(page).toHaveURL(new RegExp(`${LESSON}$`));
    await hydrated(page);
    await page.keyboard.press('ArrowLeft');
    await expect(page).toHaveURL(new RegExp(`${prev}$`));
    await hydrated(page);
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(new RegExp(`${LESSON}$`));

    // Not while typing, and not with modifiers.
    await hydrated(page);
    await page.keyboard.press('Shift+J');
    await page.keyboard.press('Alt+ArrowRight');
    await expect(page).toHaveURL(new RegExp(`${LESSON}$`));

    await page.getByTestId('next-lesson').click();
    await expect(page).toHaveURL(new RegExp(`${next}$`));
  });

  test('skip link moves focus to the content', async ({ page }) => {
    await page.goto(LESSON);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  });

  test('drawer navigation on phones', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto(LESSON);
    await hydrated(page);
    await expect(page.getByTestId('sidebar')).toBeHidden();
    await page.getByTestId('nav-open').click();
    const drawer = page.getByTestId('nav-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('a[aria-current="page"]').filter({ hasText: 'Records' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    await page.getByTestId('nav-open').click();
    await drawer.getByRole('link', { name: 'Glossary' }).click();
    await expect(page).toHaveURL(/\/glossary\/$/);
    await expect(drawer).toBeHidden();
  });

  test('track page lists modules and links lessons', async ({ page }) => {
    await page.goto('/java/');
    await expect(page.getByRole('heading', { level: 1, name: 'Modern Java' })).toBeVisible();
    await expect(page.locator('[data-module]')).toHaveCount(6);
    await page.locator('main').locator(`a[href="${LESSON}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${LESSON}$`));
  });

  test('custom 404', async ({ page }) => {
    await page.goto('/not-a-page/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/isn.t in the manual/);
    await expect(page.getByRole('link', { name: /Modern Java/ }).first()).toBeVisible();
  });
});
