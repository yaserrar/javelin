import { expect, test } from '@playwright/test';
import { LESSON, WIDTHS, expectAxeClean, expectNoHorizontalOverflow, hydrated, setTheme, watchConsole } from './helpers';
import { currentText, installSpeechStub, selectContents, spoken } from './speech-stub';

const player = '[data-testid="listen-player"]';

/** The player slides and fades in: measure it once its entrance animation has finished. */
async function playerSettled(page: import('@playwright/test').Page, selector: string) {
  await page.locator(selector).waitFor({ state: 'visible' });
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return !!el && el.getAnimations({ subtree: true }).every((a) => a.playState !== 'running');
    },
    selector,
  );
}

test.describe('read aloud', () => {
  test('lesson button reads the lesson in order, prose only, then closes', async ({ page }) => {
    const problems = watchConsole(page);
    await installSpeechStub(page, { delay: 5 });
    await page.goto(LESSON);
    await hydrated(page);
    await page.getByTestId('listen-lesson').click();
    await expect(page.locator(player)).toBeVisible();
    await expect(page.getByTestId('listen-title')).toContainText('Records');
    // Plays to the end, then the player closes.
    await expect(page.locator(player)).toBeHidden({ timeout: 20_000 });

    const texts = (await spoken(page)).map((u) => u.text);
    expect(texts[0]).toBe('Records');
    const idx = (needle: string) => texts.findIndex((t) => t.includes(needle));
    // Intro, objectives, sections, takeaways, in order.
    expect(idx('Declare a record')).toBeGreaterThan(0);
    expect(idx('Why records exist')).toBeGreaterThan(idx('Declare a record'));
    expect(idx('Shallow immutability')).toBeGreaterThan(idx('Why records exist'));
    expect(idx('Key takeaways')).toBeGreaterThan(idx('Record or class?'));
    // Callouts, table cells, compare notes and code captions are read…
    expect(idx('Pitfall')).toBeGreaterThan(0);
    expect(idx('Accessors are not getters')).toBeGreaterThan(0);
    expect(idx('the object is its data')).toBeGreaterThan(0);
    expect(idx('Two records with the same components are equals')).toBeGreaterThan(0);
    expect(idx('returns a new record instead of changing this one')).toBeGreaterThan(0);
    // …code, code panes and output are not, nor the interview corner and quiz.
    for (const t of texts) {
      expect(t).not.toMatch(/public class|System\.out|println|Point\[x=1|readonly x: number|MoneyDemo\.java/);
      expect(t).not.toMatch(/Copy|Compiles/);
    }
    expect(idx('What does the compiler generate for a record?')).toBe(-1);
    // Inline code is cleaned for speech.
    expect(texts.some((t) => t.includes('NotBlank') || t.includes('List.copyOf'))).toBe(true);
    expect(texts.some((t) => /`|\*\*/.test(t))).toBe(false);
    expect(problems).toEqual([]);
  });

  test('section button reads that section from its start', async ({ page }) => {
    await installSpeechStub(page, { auto: false });
    await page.goto(LESSON);
    await hydrated(page);
    const button = page.locator('[data-testid="listen-section"][data-section="compact-constructor"]');
    await expect(button).toHaveAccessibleName('Listen to “Validation with a compact constructor”');
    await button.click();
    await expect(page.locator(player)).toBeVisible();
    expect(await currentText(page)).toBe('Validation with a compact constructor');
    await expect(page.getByTestId('listen-title')).toContainText('Validation with a compact constructor');
    await page.getByTestId('listen-next').click();
    expect(await currentText(page)).toBe('A record should never exist in an invalid state.');
    await expect(button).toHaveAccessibleName(/Pause reading/);
    // The sentence is highlighted with the Custom Highlight API.
    expect(await page.evaluate(() => CSS.highlights.has('listen-sentence'))).toBe(true);
  });

  test('selecting text shows a Listen button that reads the selection', async ({ page }) => {
    await installSpeechStub(page, { auto: false });
    await page.goto(LESSON);
    await hydrated(page);
    const para = '[data-section="compact-constructor"] p[data-speak]';
    await page.locator(para).first().scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -200));
    await selectContents(page, para, 0);
    const button = page.getByTestId('listen-selection');
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('data-placement', 'above');
    const [b, p] = [await button.boundingBox(), await page.locator(para).first().boundingBox()];
    expect(b!.y + b!.height).toBeLessThanOrEqual(p!.y + 1);

    await button.click();
    await expect(page.locator(player)).toBeVisible();
    await expect(button).toBeHidden();
    const texts = (await spoken(page)).map((u) => u.text);
    expect(texts[0]).toBe('A record should never exist in an invalid state.');
    await expect(page.getByTestId('listen-title')).toContainText('Selected text');

    // A selection inside code offers nothing; clearing the selection hides the button.
    await selectContents(page, '[data-code-block] code', 0);
    await page.waitForTimeout(150);
    await expect(button).toBeHidden();
    await selectContents(page, para, 1);
    await expect(button).toBeVisible();
    await page.evaluate(() => window.getSelection()!.removeAllRanges());
    await expect(button).toBeHidden();
  });

  test('selection button flips below near the top edge and stays on screen', async ({ page }) => {
    await installSpeechStub(page, { auto: false });
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w.width, height: w.height });
      await page.goto(LESSON);
      await hydrated(page);
      // The summary paragraph, scrolled right under the header.
      await page.evaluate(() => {
        const p = document.querySelector('[data-listen-part="intro"] p')!;
        window.scrollBy(0, p.getBoundingClientRect().top - 60);
      });
      await selectContents(page, '[data-listen-part="intro"] p', 0);
      const button = page.getByTestId('listen-selection');
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute('data-placement', 'below');
      const box = (await button.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(w.width);
      expect(box.y).toBeGreaterThanOrEqual(56);
      expect(box.y + box.height).toBeLessThanOrEqual(w.height);
      await expectNoHorizontalOverflow(page);
    }
  });

  test('player controls: pause/resume, next/previous, speed and voice persist, stop', async ({ page }) => {
    await installSpeechStub(page, { auto: false });
    await page.goto(LESSON);
    await hydrated(page);
    await page.getByTestId('listen-lesson').click();
    const toggle = page.getByTestId('listen-toggle');
    await expect(toggle).toHaveAccessibleName('Pause');
    await expect(page.getByTestId('listen-position')).toHaveText(/^1\/\d+$/);
    expect(await page.evaluate(() => document.body.style.paddingBottom)).not.toBe('');

    await toggle.click();
    await expect(toggle).toHaveAccessibleName('Resume');
    await expect(page.getByTestId('listen-lesson')).toHaveText('Resume');
    expect(await page.evaluate(() => (window as unknown as { __speech: { paused: boolean } }).__speech.paused)).toBe(true);
    await toggle.click();
    await expect(toggle).toHaveAccessibleName('Pause');

    await page.getByTestId('listen-next').click();
    await expect(page.getByTestId('listen-position')).toHaveText(/^2\//);
    const second = await currentText(page);
    expect(second).toContain('Immutable data carriers');
    await page.getByTestId('listen-prev').click();
    expect(await currentText(page)).toBe('Records');

    // Voices: English only, Premium first.
    const voice = page.getByTestId('listen-voice');
    const options = await voice.locator('option').allTextContents();
    expect(options[0]).toContain('Ava (Premium)');
    expect(options.join(' ')).not.toContain('Amélie');

    await page.getByTestId('listen-rate').selectOption('1.5');
    await voice.selectOption({ label: 'Google UK English Female · en-GB' });
    const last = (await spoken(page)).at(-1)!;
    expect(last.rate).toBe(1.5);
    expect(last.voice).toBe('Google UK English Female');

    await page.getByTestId('listen-stop').click();
    await expect(page.locator(player)).toBeHidden();
    await expect(page.getByTestId('listen-lesson')).toBeFocused();
    expect(await currentText(page)).toBeNull();
    expect(await page.evaluate(() => document.body.style.paddingBottom)).toBe('');

    await page.reload();
    await hydrated(page);
    await page.getByTestId('listen-lesson').click();
    await expect(page.getByTestId('listen-rate')).toHaveValue('1.5');
    const after = (await spoken(page)).at(-1)!;
    expect(after.rate).toBe(1.5);
    expect(after.voice).toBe('Google UK English Female');
  });

  test('keyboard: l toggles play/pause, Esc in the player stops', async ({ page }) => {
    await installSpeechStub(page, { auto: false });
    await page.goto(LESSON);
    await hydrated(page);
    await page.keyboard.press('l');
    await expect(page.locator(player)).toBeVisible();
    await expect(page.getByTestId('listen-toggle')).toHaveAccessibleName('Pause');
    await page.keyboard.press('l');
    await expect(page.getByTestId('listen-toggle')).toHaveAccessibleName('Resume');
    await page.keyboard.press('Shift+L');
    await expect(page.getByTestId('listen-toggle')).toHaveAccessibleName('Resume');
    await page.getByTestId('listen-toggle').focus();
    await page.keyboard.press('Escape');
    await expect(page.locator(player)).toBeHidden();
  });

  test('stops on navigation; one reading at a time', async ({ page }) => {
    await installSpeechStub(page, { auto: false });
    await page.goto(LESSON);
    await hydrated(page);
    await page.getByTestId('listen-lesson').click();
    await page.locator('[data-testid="listen-section"][data-section="immutability"]').click();
    expect(await currentText(page)).toBe('Shallow immutability');
    await expect(page.getByTestId('listen-title')).toContainText('Shallow immutability');
    await expect(page.getByTestId('listen-lesson')).toHaveText('Listen');

    await page.getByTestId('next-lesson').click();
    await expect(page).not.toHaveURL(new RegExp(`${LESSON}$`));
    await expect(page.locator(player)).toBeHidden();
    expect(await currentText(page)).toBeNull();
  });

  test('nothing is rendered without speech synthesis', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
      // @ts-expect-error removing the API on purpose
      delete window.speechSynthesis;
      // @ts-expect-error removing the API on purpose
      delete window.SpeechSynthesisUtterance;
    });
    await page.goto(LESSON);
    await hydrated(page);
    await expect(page.getByTestId('listen-lesson')).toHaveCount(0);
    await expect(page.getByTestId('listen-section')).toHaveCount(0);
    await selectContents(page, '[data-listen-section] p[data-speak]', 0);
    await page.waitForTimeout(150);
    await expect(page.getByTestId('listen-selection')).toHaveCount(0);
  });

  for (const w of WIDTHS) {
    test(`player fits at ${w.width}px`, async ({ page }) => {
      await installSpeechStub(page, { auto: false });
      await page.setViewportSize({ width: w.width, height: w.height });
      await page.goto(LESSON);
      await hydrated(page);
      await page.getByTestId('listen-lesson').click();
      await playerSettled(page, player);
      const box = (await page.locator(player).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(w.width);
      expect(box.y + box.height).toBeLessThanOrEqual(w.height);
      for (const id of ['listen-toggle', 'listen-stop', 'listen-rate', 'listen-voice', 'listen-next']) {
        await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
      }
      await expectNoHorizontalOverflow(page);
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`axe clean with the player open · ${theme}`, async ({ page }) => {
      await installSpeechStub(page, { auto: false });
      await setTheme(page, theme);
      for (const w of [WIDTHS[0], WIDTHS[2]]) {
        await page.setViewportSize({ width: w.width, height: w.height });
        await page.goto(LESSON);
        await hydrated(page);
        await page.getByTestId('listen-lesson').click();
        await expect(page.locator(player)).toBeVisible();
        await expect(page.locator(player)).toHaveAccessibleName('Read aloud');
        await playerSettled(page, player);
        await expectAxeClean(page);
      }
    });
  }
});
