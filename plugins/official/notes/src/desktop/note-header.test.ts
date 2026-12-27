import { expect, it } from 'vitest';
import { nextTitleHidden } from './note-header';

it('keeps the title visible near the top and until the scroll is deliberate', () => {
  expect(nextTitleHidden(false, 0, 32)).toBe(false);
  expect(nextTitleHidden(false, 128, 130)).toBe(false);
  expect(nextTitleHidden(false, 128, 148)).toBe(true);
});

it('ignores small reverse deltas but reveals the title on an upward scroll', () => {
  expect(nextTitleHidden(true, 180, 179)).toBe(true);
  expect(nextTitleHidden(true, 180, 164)).toBe(false);
  expect(nextTitleHidden(true, 6, 0)).toBe(false);
});
