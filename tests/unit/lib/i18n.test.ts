import { describe, expect, it } from 'vitest';
import { resolveLanguage } from '../../../src/lib/i18n.js';

// every it.each below passes [header, expected language] pairs to this
const check = (header: string, expected: string) => {
  expect(resolveLanguage(header)).toBe(expected);
};

describe('resolveLanguage', () => {
  it('falls back to English when there is no header', () => {
    expect(resolveLanguage(undefined)).toBe('en');
    expect(resolveLanguage('')).toBe('en');
  });

  it.each([
    ['uk', 'uk'],
    ['ru', 'uk'], // Russian speakers get Ukrainian emails too
    ['en', 'en'],
    ['de', 'en'], // any other language gets English
  ])('maps a single language: %s → %s', check);

  it.each([
    ['uk-UA', 'uk'],
    ['ru-RU', 'uk'],
    ['UK-ua', 'uk'],
    ['en-US', 'en'],
  ])('ignores the region and the letter case: %s → %s', check);

  it.each([
    ['ru-RU,ru;q=0.9,en;q=0.8', 'uk'],
    ['de-DE,de;q=0.9', 'en'],
    ['de,uk;q=0.5', 'en'], // Ukrainian is only a backup for this user
    ['en;q=0.5,uk;q=0.9', 'uk'], // q decides, not the position in the header
    ['en;q=0.5,uk', 'uk'], // no q means q=1
  ])('takes only the top choice by q: %s → %s', check);

  it.each([
    ['uk,en', 'uk'],
    ['en,uk', 'en'],
    ['en;q=0.8,uk;q=0.8', 'en'],
  ])('takes the first one in the header when q is equal: %s → %s', check);

  it.each([
    ['*', 'en'],
    ['*,uk;q=0.5', 'uk'], // the wildcard is skipped, the next choice wins
    ['uk;q=0', 'en'], // q=0 means "not acceptable"
    ['en;q=0,uk;q=0.1', 'uk'],
    ['en;q=abc,uk;q=0.1', 'uk'], // a broken q drops the entry
    [',,', 'en'],
  ])('skips entries that are not a real choice: %s → %s', check);

  it('tolerates spaces and extra parameters', () => {
    expect(resolveLanguage(' uk ; q=0.9 , en ; q=0.8')).toBe('uk');
    expect(resolveLanguage('en;level=1;q=0.5,uk')).toBe('uk');
  });
});
