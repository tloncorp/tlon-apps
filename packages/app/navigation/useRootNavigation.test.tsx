import { act, create } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';

import { useRootNavigation } from './utils';

vi.hoisted(() => {
  vi.stubGlobal('__DEV__', false);
});

// Signed out, the api client has no node, so reading the current user throws.
vi.mock('@tloncorp/api/client', async () => ({
  ...(await vi.importActual<object>('@tloncorp/api/client')),
  getCurrentUserId: () => {
    throw new Error('Client not initialized');
  },
}));
// As on native, where there's no current user until sign-in.
vi.mock('../hooks/useCurrentUser', () => ({
  useCurrentUserId: () => {
    throw new Error('Missing user id');
  },
}));
vi.mock('@react-navigation/native', async () => ({
  ...(await vi.importActual<object>('@react-navigation/core')),
  useNavigation: () => ({ navigate: vi.fn(), dispatch: vi.fn() }),
}));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ log: vi.fn() }),
}));
vi.mock('@tloncorp/shared/db', () => ({}));
vi.mock('@tloncorp/shared/store', () => ({
  useOwnBotResolver: () => () => null,
}));
vi.mock('../utils/botSettings', () => ({}));
vi.mock('@tloncorp/ui', () => ({
  useGlobalSearch: () => ({ lastOpenTab: 'Home' }),
  useIsWindowNarrow: () => true,
}));

function Probe() {
  useRootNavigation();
  return null;
}

describe('useRootNavigation', () => {
  // BranchProvider mounts these helpers before sign-in.
  it('mounts while signed out', () => {
    expect(() => {
      act(() => {
        create(<Probe />);
      });
    }).not.toThrow();
  });
});
