import { describe, expect, test } from 'vitest';
import { inlineLinks, inlineToText, parseInline } from '~/lib/inline';
import { excerpt, fold, matchRanges, score, terms } from '~/lib/search';
import { prevNext, availableEntries, refToHref, isLiveHref } from '~/lib/content';

describe('inline markup', () => {
  test('parses code, bold, italic and links', () => {
    expect(parseInline('a `x` **b** *c* [d](/java/records/)')).toEqual([
      { t: 'text', v: 'a ' },
      { t: 'code', v: 'x' },
      { t: 'text', v: ' ' },
      { t: 'strong', c: [{ t: 'text', v: 'b' }] },
      { t: 'text', v: ' ' },
      { t: 'em', c: [{ t: 'text', v: 'c' }] },
      { t: 'text', v: ' ' },
      { t: 'link', href: '/java/records/', c: [{ t: 'text', v: 'd' }] },
    ]);
  });
  test('code content is literal and stars between spaces stay text', () => {
    expect(inlineToText('`**not bold**` and 2 * 3 * 4')).toBe('**not bold** and 2 * 3 * 4');
  });
  test('nested markup in bold and links', () => {
    expect(inlineToText('**the `@Bean` method** see [`List.of`](https://docs.oracle.com)')).toBe(
      'the @Bean method see List.of',
    );
    expect(inlineLinks('[a](/x/) and [b](https://y)')).toEqual(['/x/', 'https://y']);
  });
});

describe('search', () => {
  test('folds case and accents and maps back to the original', () => {
    const f = fold('Éléa');
    expect(f.text).toBe('elea');
    expect(matchRanges('Café crème', terms('CREME'))).toEqual([[5, 10]]);
  });
  test('title matches outrank body matches; typos still find titles', () => {
    expect(score(terms('record'), 'Records')).toBeGreaterThan(
      score(terms('record'), 'Immutability', 'records and more'),
    );
    expect(score(terms('sprng'), 'Spring Boot')).toBeGreaterThan(0);
    expect(score(terms('java'), 'Jakarta validation')).toBe(0);
  });
  test('excerpt centres on the first match', () => {
    const text = 'a '.repeat(80) + 'needle ' + 'b '.repeat(80);
    expect(excerpt(text, ['needle'], 40)).toContain('needle');
  });
});

describe('content helpers', () => {
  test('prev/next walks the existing lessons in course order', () => {
    if (availableEntries.length < 2) return;
    const [a, b] = availableEntries;
    expect(prevNext(a.ref).next?.ref).toBe(b.ref);
    expect(prevNext(b.ref).prev?.ref).toBe(a.ref);
    expect(prevNext(a.ref).prev).toBeUndefined();
  });
  test('refs become URLs and live links are known', () => {
    expect(refToHref('java/records#compact-constructor')).toBe('/java/records/#compact-constructor');
    expect(isLiveHref('/interview/')).toBe(true);
    expect(isLiveHref('/java/records/')).toBe(true);
    expect(isLiveHref('/java/not-a-lesson/')).toBe(false);
  });
});
