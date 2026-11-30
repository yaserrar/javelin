import { describe, expect, test } from 'vitest';
import { rankVoices } from '~/lib/listen';
import { cleanForSpeech, splitSentences } from '~/lib/speech-text';

describe('cleanForSpeech', () => {
  test.each([
    ['Annotate it with @Transactional.', 'Annotate it with Transactional.'],
    ['Use @Valid @RequestBody here', 'Use Valid RequestBody here'],
    ['Write to admin@example.com', 'Write to admin@example.com'],
    ['A List<String> of names', 'A List of String of names'],
    ['A Map<K, V> lookup', 'A Map of K and V lookup'],
    ['Map<String, List<Integer>> nested', 'Map of String and List of Integer nested'],
    ['Function<A, B, C> three', 'Function of A, B and C three'],
    ['new ArrayList<>() is fine', 'new ArrayList is fine'],
    ['Never compare strings with == in Java', 'Never compare strings with double equals in Java'],
    ['a === b in TypeScript', 'a triple equals b in TypeScript'],
    ['x != y', 'x not equals y'],
    ['x -> x * 2', 'x arrow x 2'],
    ['(a) => a', '(a) arrow a'],
    ['Use String::length here', 'Use String method reference length here'],
    ['Call getName() then List.of()', 'Call getName then List.of'],
    ['Records, e.g. DTOs, are values', 'Records, for example DTOs, are values'],
    ['Final, i.e. not reassignable', 'Final, that is not reassignable'],
    ['See https://docs.spring.io/spring-boot/ for more', 'See for more'],
    ['Java · Records', 'Java, Records'],
    ['if (a < b && c > d) return', 'if (a < b and c > d) return'],
  ])('%s', (input, expected) => {
    expect(cleanForSpeech(input)).toBe(expected);
  });

  test('leaves plain prose alone', () => {
    const prose = 'A record is a class whose whole meaning is its data.';
    expect(cleanForSpeech(prose)).toBe(prose);
  });
});

describe('splitSentences', () => {
  test('splits prose into sentences with offsets', () => {
    const text = 'Records are final. They can implement interfaces! Can they extend a class? No.';
    const s = splitSentences(text);
    expect(s.map((x) => x.text)).toEqual([
      'Records are final.',
      'They can implement interfaces!',
      'Can they extend a class?',
      'No.',
    ]);
    for (const x of s) expect(text.slice(x.start, x.end)).toBe(x.text);
  });

  test('does not break inside code-like dots or after e.g. / i.e.', () => {
    const text = 'Call List.of(1, 2) to build it. Use a value type, e.g. Money, or a DTO, i.e. a record. Done.';
    expect(splitSentences(text).map((x) => x.text)).toEqual([
      'Call List.of(1, 2) to build it.',
      'Use a value type, e.g. Money, or a DTO, i.e. a record.',
      'Done.',
    ]);
  });

  test('drops empty and punctuation-only pieces', () => {
    expect(splitSentences('  ').length).toBe(0);
    expect(splitSentences('One. … Two. !').map((x) => x.text)).toEqual(['One.', '… Two. !']);
    expect(splitSentences('— ').length).toBe(0);
  });
});

describe('rankVoices', () => {
  test('keeps English voices, best first', () => {
    const voices = [
      { name: 'Alex', lang: 'en-US', voiceURI: 'alex', default: true },
      { name: 'Amélie', lang: 'fr-CA', voiceURI: 'amelie', default: false },
      { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'g-uk', default: false },
      { name: 'Samantha (Enhanced)', lang: 'en-US', voiceURI: 'sam-enh', default: false },
      { name: 'Ava (Premium)', lang: 'en-US', voiceURI: 'ava-prem', default: false },
      { name: 'Karen', lang: 'en_AU', voiceURI: 'karen', default: false },
    ];
    expect(rankVoices(voices).map((v) => v.uri)).toEqual(['ava-prem', 'sam-enh', 'g-uk', 'alex', 'karen']);
  });
});
