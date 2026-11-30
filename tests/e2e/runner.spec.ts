// "Edit & run": the editor, the local runner and their failure modes, on the static build. The
// e2e runner (playwright.config.ts) listens on its own port and only accepts the e2e site.
import { expect, test, type Page } from '@playwright/test';
import { RUNNER_PORT } from '../../playwright.config';
import {
  LESSON,
  WIDTHS,
  expectAxeClean,
  expectNoHorizontalOverflow,
  hydrated,
  setTheme,
  watchConsole,
} from './helpers';

const block = (page: Page) => page.locator('[data-code-block]').filter({ hasText: 'MoneyDemo.java' }).first();
const editor = (page: Page) => block(page).locator('.cm-content');

async function useRunner(page: Page, port = RUNNER_PORT) {
  await page.addInitScript((url) => {
    (window as unknown as { __JAVELIN_RUNNER_URL__: string }).__JAVELIN_RUNNER_URL__ = url;
  }, `http://127.0.0.1:${port}`);
}

async function openEditor(page: Page) {
  await page.goto(LESSON);
  await hydrated(page);
  await block(page).getByTestId('edit-run').click();
  await expect(editor(page)).toBeVisible();
  await expect(editor(page)).toBeFocused();
}

async function replaceCode(page: Page, code: string) {
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(code);
}

const HELLO = `public class MoneyDemo {
    public static void main(String[] args) {
        System.out.println("Edited in the browser");
    }
}`;

test.describe('edit & run', () => {
  test('runs the original program and matches the verified output', async ({ page }) => {
    const problems = watchConsole(page);
    await useRunner(page);
    await openEditor(page);
    await expect(block(page).getByTestId('edit-run')).toHaveAttribute('aria-expanded', 'true');
    await expect(block(page).getByTestId('edit-state')).toHaveText('Original code');
    await block(page).getByTestId('run-code').click();
    await expect(block(page).getByTestId('run-stdout')).toContainText('2499', { timeout: 20_000 });
    await expect(block(page).getByTestId('run-exit')).toHaveText('exit 0');
    await expect(block(page).getByTestId('run-matches')).toHaveText('Matches the verified output');
    expect(problems).toEqual([]);
  });

  test('edit, run with Cmd/Ctrl+Enter, reset', async ({ page }) => {
    await useRunner(page);
    await openEditor(page);
    await replaceCode(page, HELLO);
    await expect(block(page).getByTestId('edit-state')).toHaveText(/Edited/);
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(block(page).getByTestId('run-stdout')).toHaveText('Edited in the browser', {
      timeout: 20_000,
    });
    await expect(block(page).getByTestId('run-matches')).toHaveCount(0);

    await block(page).getByTestId('reset-code').click();
    await expect(editor(page)).toContainText('record Money(long cents, String currency)');
    await expect(block(page).getByTestId('edit-state')).toHaveText('Original code');
    await expect(block(page).getByTestId('reset-code')).toBeDisabled();
  });

  test('compile errors are shown as errors', async ({ page }) => {
    await useRunner(page);
    await openEditor(page);
    await replaceCode(
      page,
      'public class MoneyDemo {\n    public static void main(String[] args) {\n        int x = "not a number";\n    }\n}',
    );
    await block(page).getByTestId('run-code').click();
    const stderr = block(page).getByTestId('run-stderr');
    await expect(stderr).toContainText('incompatible types', { timeout: 20_000 });
    await expect(block(page).getByTestId('run-exit')).not.toHaveText('exit 0');
    await expect(block(page).getByText('Errors', { exact: true })).toBeVisible();
  });

  test('a program that never ends is stopped', async ({ page }) => {
    await useRunner(page);
    await openEditor(page);
    await replaceCode(
      page,
      'public class MoneyDemo {\n    public static void main(String[] args) {\n        while (true) { }\n    }\n}',
    );
    await block(page).getByTestId('run-code').click();
    await expect(block(page).getByTestId('run-code')).toHaveText(/Running/);
    await expect(block(page).getByTestId('run-timeout')).toHaveText(/Timed out after \d+ s/, {
      timeout: 20_000,
    });
  });

  test('edits are kept after a reload until reset', async ({ page }) => {
    await useRunner(page);
    await openEditor(page);
    await replaceCode(page, HELLO);
    await page.waitForTimeout(400); // debounced save
    await page.reload();
    await hydrated(page);
    await block(page).getByTestId('edit-run').click();
    await expect(editor(page)).toContainText('Edited in the browser');
    await expect(block(page).getByTestId('edit-state')).toHaveText(/Edited/);
    await block(page).getByTestId('reset-code').click();
    await page.reload();
    await hydrated(page);
    await block(page).getByTestId('edit-run').click();
    await expect(editor(page)).toContainText('record Money');

    // Closing the editor brings back the lesson code and focus on the button.
    await block(page).getByTestId('edit-run').click();
    await expect(editor(page)).toHaveCount(0);
    await expect(block(page).locator('[data-output]')).toContainText('Output · verified');
    await expect(block(page).getByTestId('edit-run')).toBeFocused();
  });

  test('explains how to start the runner when it is not running', async ({ page }) => {
    await useRunner(page, 3699);
    await openEditor(page);
    const notice = block(page).getByTestId('runner-offline');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('npm run runner');
    await expect(notice.getByRole('button', { name: 'Copy the command' })).toBeVisible();
    await block(page).getByTestId('run-code').click();
    await expect(notice).toBeVisible();
  });

  test('compare panes and quiz code get it too; other snippets do not', async ({ page }) => {
    await page.goto(LESSON);
    await hydrated(page);
    await expect(
      page.locator('[data-compare]').first().getByRole('button', { name: 'Edit & run Points.java' }),
    ).toBeVisible();
    const compile = page.locator('[data-code-block][data-verify="compile"]').first();
    await expect(compile.getByTestId('edit-run')).toHaveCount(0);
    const spring = page.locator('[data-code-block][data-verify="spring"]').first();
    await expect(spring.getByTestId('edit-run')).toHaveCount(0);
    await expect(page.getByTestId('quiz').getByTestId('edit-run')).toHaveCount(1);
  });

  for (const w of WIDTHS) {
    test(`editor and output fit at ${w.width}px`, async ({ page }) => {
      await useRunner(page);
      await page.setViewportSize({ width: w.width, height: w.height });
      await openEditor(page);
      await block(page).getByTestId('run-code').click();
      await expect(block(page).getByTestId('run-stdout')).toBeVisible({ timeout: 20_000 });
      await expectNoHorizontalOverflow(page);
      const b = (await block(page).boundingBox())!;
      for (const id of ['run-code', 'reset-code', 'edit-run']) {
        const box = (await block(page).getByTestId(id).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(b.x);
        expect(box.x + box.width).toBeLessThanOrEqual(b.x + b.width + 0.5);
      }
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`axe clean with the editor open · ${theme}`, async ({ page }) => {
      await useRunner(page);
      await setTheme(page, theme);
      for (const w of [WIDTHS[0], WIDTHS[2]]) {
        await page.setViewportSize({ width: w.width, height: w.height });
        await openEditor(page);
        await block(page).getByTestId('run-code').click();
        await expect(block(page).getByTestId('run-stdout')).toBeVisible({ timeout: 20_000 });
        await expectAxeClean(page);
      }
    });
  }
});
