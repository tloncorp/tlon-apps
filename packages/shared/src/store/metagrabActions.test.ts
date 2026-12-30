import * as api from '@tloncorp/api/client/metagrabApi';
import { beforeEach, expect, test, vi } from 'vitest';

import { getLinkMetaWithFallback } from './metagrabActions';

vi.mock('@tloncorp/api/client/metagrabApi', () => ({
  getLinkMetadata: vi.fn(),
  getFallbackLinkMetadata: vi.fn(),
}));

vi.mock('../db', () => ({
  getSettings: vi.fn(async () => ({ disableTlonInfraEnhancement: false })),
}));

beforeEach(() => {
  vi.mocked(api.getLinkMetadata).mockReset();
  vi.mocked(api.getFallbackLinkMetadata).mockReset();
  vi.mocked(api.getFallbackLinkMetadata).mockResolvedValue({
    type: 'error',
    reason: 'unknown error',
  });
});

test('a refused destination never reaches the hosted fallback', async () => {
  vi.mocked(api.getLinkMetadata).mockResolvedValue({
    type: 'error',
    reason: 'refused',
  });
  const result = await getLinkMetaWithFallback(
    'https://docs.internal/report?ref=example'
  );
  expect(result).toEqual({ type: 'error', reason: 'refused' });
  expect(api.getFallbackLinkMetadata).not.toHaveBeenCalled();
});

test('an ordinary lookup failure still uses the hosted fallback', async () => {
  vi.mocked(api.getLinkMetadata).mockResolvedValue({
    type: 'error',
    reason: 'bad response',
  });
  await getLinkMetaWithFallback('https://example.com/page');
  expect(api.getFallbackLinkMetadata).toHaveBeenCalledWith(
    'https://example.com/page'
  );
});
