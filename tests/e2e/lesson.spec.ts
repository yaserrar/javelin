import { expect, test } from '@playwright/test';
import { LESSON, hydrated, watchConsole } from './helpers';

test.describe('lesson page', () => {
  test('anatomy: title, meta, sections with anchors, TOC, interview corner', async ({ page }) => {
    const problems = watchConsole(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(LESSON);
    await hydrated(page);
    await expect(page).toHaveTitle(/Records/);
    await expect(page.getByRole('heading', { level: 1, name: 'Records' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Object-oriented Java');
    await expect(page.locator('h2#compact-constructor a')).toHaveAttribute('href', '#compact-constructor');

    const toc = page.getByTestId('toc');
    await expect(toc).toBeVisible();
    await toc.getByRole('link', { name: 'Shallow immutability' }).click();
    await expect(page).toHaveURL(/#immutability$/);
    await expect(toc.getByRole('link', { name: 'Shallow immutability' })).toHaveAttribute(
      'aria-current',
      'location',
    );

    const corner = page.getByTestId('interview-corner');
    const q2 = corner.getByRole('button', { name: /Are records immutable/ });
    await expect(q2).toHaveAttribute('aria-expanded', 'false');
    await q2.click();
    await expect(q2).toHaveAttribute('aria-expanded', 'true');
    await expect(corner.locator('[data-answer]').nth(1)).toContainText('Shallowly');
    await expect(corner.locator('[data-answer]').nth(1).locator('[data-code-block]')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('code blocks: badges, output panels, highlighted lines', async ({ page }) => {
    await page.goto(LESSON);
    const run = page.locator('[data-code-block][data-verify="run"]').nth(1);
    await expect(run).toContainText('Compiles · Java 21');
    await expect(run.locator('[data-output]')).toContainText('Output · verified');
    await expect(run.locator('[data-hl]').first()).toBeVisible();
    await expect(page.locator('[data-code-block][data-verify="spring"]').first()).toContainText(
      'Compiles · Spring Boot 4.2',
    );
  });

  test('copy button copies the code', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(LESSON);
    await hydrated(page);
    const block = page.locator('[data-code-block]').filter({ hasText: 'MoneyDemo.java' }).first();
    await block.getByRole('button', { name: /Copy/ }).click();
    await expect(block.getByRole('button', { name: 'Copied' })).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('public class MoneyDemo');
    expect(text).not.toMatch(/^\s*1\s/); // no line numbers
  });

  test('compare block: side by side when wide, stacked on phones', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(LESSON);
    const panes = page.locator('[data-compare-panes]').first().locator(':scope > [data-code-block]');
    await expect(panes).toHaveCount(2);
    let [a, b] = [await panes.nth(0).boundingBox(), await panes.nth(1).boundingBox()];
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
    expect(b!.x).toBeGreaterThan(a!.x + a!.width - 1);
    await expect(panes.nth(0)).toContainText('TypeScript');
    await expect(panes.nth(1)).toContainText('Java');

    await page.setViewportSize({ width: 375, height: 740 });
    [a, b] = [await panes.nth(0).boundingBox(), await panes.nth(1).boundingBox()];
    expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1);
    expect(Math.abs(a!.x - b!.x)).toBeLessThan(2);
  });

  test('quiz: check answers, see explanations, score, retry, best score kept', async ({ page }) => {
    await page.goto(LESSON);
    await hydrated(page);
    const quiz = page.getByTestId('quiz');
    const questions = quiz.locator('[data-quiz-question]');
    const n = await questions.count();
    expect(n).toBeGreaterThanOrEqual(3);

    // First question right (`user.name()`), the others wrong or right as they come.
    const q1 = questions.nth(0);
    await expect(q1.getByRole('button', { name: 'Check answer' })).toBeDisabled();
    await q1.getByText('user.name()', { exact: true }).click();
    await q1.getByRole('button', { name: 'Check answer' }).click();
    await expect(q1.locator('[data-quiz-feedback]')).toHaveAttribute('data-quiz-feedback', 'right');
    await expect(q1).toContainText('Record accessors have the same name');

    const q2 = questions.nth(1);
    await q2.getByText('false', { exact: true }).click();
    await q2.getByRole('button', { name: 'Check answer' }).click();
    await expect(q2.locator('[data-quiz-feedback]')).toHaveAttribute('data-quiz-feedback', 'wrong');
    await expect(q2.locator('label[data-state="right"]')).toHaveCount(1);
    await expect(q2.locator('label[data-state="wrong"]')).toHaveCount(1);

    for (let i = 2; i < n; i++) {
      const q = questions.nth(i);
      await q.locator('label').first().click();
      await q.getByRole('button', { name: 'Check answer' }).click();
    }
    const score = page.getByTestId('quiz-score');
    await expect(score).not.toContainText('checked');
    await expect(page.getByTestId('quiz-best')).toBeVisible();
    const best = await page.getByTestId('quiz-best').textContent();

    await score.getByRole('button', { name: 'Try again' }).click();
    await expect(questions.nth(0).getByRole('button', { name: 'Check answer' })).toBeDisabled();
    await page.reload();
    await hydrated(page);
    await expect(page.getByTestId('quiz-best')).toHaveText(best!);
  });

  test('mark as done persists and shows in the sidebar, track page and home', async ({ page }) => {
    await page.goto(LESSON);
    await hydrated(page);
    const button = page.getByTestId('mark-done');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('mark-done-lg')).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await hydrated(page);
    await expect(page.getByTestId('mark-done')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('sidebar').locator(`a[href="${LESSON}"]`)).toHaveAttribute(
      'data-done',
      'true',
    );
    await expect(page.getByTestId('overall-progress')).toHaveAttribute('aria-label', /1 of \d+ lessons done/);

    await page.goto('/java/');
    await expect(page.locator(`[data-lesson-row="java/records"] [data-done]`)).toBeVisible();
    await expect(page.getByTestId('track-progress')).toContainText('1 of');

    await page.goto('/');
    await expect(page.getByTestId('roadmap-java').getByTestId('home-track-progress')).toContainText('1/');
    await expect(page.getByTestId('continue-card')).toBeVisible();

    await page.goto(LESSON);
    await hydrated(page);
    await page.getByTestId('mark-done').click();
    await expect(page.getByTestId('mark-done')).toHaveAttribute('aria-pressed', 'false');
  });

  test('on phones the TOC folds into a disclosure', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto(LESSON);
    await hydrated(page);
    await expect(page.getByTestId('toc')).toBeHidden();
    const box = page.getByTestId('toc-mobile');
    const button = box.getByRole('button', { name: /On this page/ });
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await box.getByRole('link', { name: 'Record or class?' }).click();
    await expect(page).toHaveURL(/#record-or-class$/);
  });

  test('theme toggle switches and remembers the theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(LESSON);
    await hydrated(page);
    const html = page.locator('html');
    await expect(html).not.toHaveClass(/dark/);
    const bgLight = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveClass(/dark/);
    const bgDark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bgDark).not.toBe(bgLight);
    // Code tokens follow the theme without a re-render.
    const tokenColor = await page
      .locator('.code-line span[style]')
      .first()
      .evaluate((el) => getComputedStyle(el).color);
    await page.reload();
    await expect(html).toHaveClass(/dark/);
    await page.getByTestId('theme-toggle').click();
    await expect(html).not.toHaveClass(/dark/);
    const tokenLight = await page
      .locator('.code-line span[style]')
      .first()
      .evaluate((el) => getComputedStyle(el).color);
    expect(tokenLight).not.toBe(tokenColor);
  });
});
