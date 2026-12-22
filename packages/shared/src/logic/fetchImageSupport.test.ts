import { expect, test } from 'vitest';

import { deskVersionServesFetchImage } from './fetchImageSupport';

test('image mode is served from 12.7.0', () => {
  expect(deskVersionServesFetchImage('12.7.0')).toBe(true);
  expect(deskVersionServesFetchImage('13.0.0')).toBe(true);
  expect(deskVersionServesFetchImage('12.6.0')).toBe(false);
  expect(deskVersionServesFetchImage(null)).toBe(false);
  expect(deskVersionServesFetchImage('n/a')).toBe(false);
});
