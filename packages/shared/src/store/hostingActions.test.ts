import * as api from '@tloncorp/api';
import { afterEach, expect, test, vi } from 'vitest';

import * as db from '../db';
import * as logic from '../logic';
import { prepareHostedNodeLogin } from './hostingActions';

afterEach(() => {
  vi.restoreAllMocks();
});

test('prepares the code once and defers ship authentication until the node is ready', async () => {
  const load = vi
    .spyOn(api, 'getShipAccessCode')
    .mockResolvedValue({ code: 'test' });
  const authenticate = vi
    .spyOn(api, 'getLandscapeAuthCookie')
    .mockResolvedValue('cookie');
  vi.spyOn(db.hostedUserNodeId, 'getValue').mockResolvedValue('zod');
  vi.spyOn(db.nodeAccessCode, 'setValue').mockResolvedValue();

  vi.spyOn(logic, 'getShipUrl').mockReturnValue('https://zod.test');
  const finish = prepareHostedNodeLogin('zod');
  expect(load).toHaveBeenCalledWith('zod');
  expect(authenticate).not.toHaveBeenCalled();
  await expect(finish()).resolves.toMatchObject({
    ship: 'zod',
    authCookie: 'cookie',
  });
  expect(authenticate).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(1);
});

test('discards the prepared code if the active node changes', async () => {
  vi.spyOn(api, 'getShipAccessCode').mockResolvedValue({ code: 'test' });
  vi.spyOn(db.hostedUserNodeId, 'getValue').mockResolvedValue('bus');
  const authenticate = vi.spyOn(api, 'getLandscapeAuthCookie');
  await expect(prepareHostedNodeLogin('zod')()).resolves.toBeNull();
  expect(authenticate).not.toHaveBeenCalled();
});

test('a failed access-code read leaves the node unauthenticated', async () => {
  vi.spyOn(api, 'getShipAccessCode').mockRejectedValue(new Error('offline'));
  const authenticate = vi.spyOn(api, 'getLandscapeAuthCookie');
  await expect(prepareHostedNodeLogin('zod')()).resolves.toBeNull();
  expect(authenticate).not.toHaveBeenCalled();
});
