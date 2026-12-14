import { SEARCH_MIN_GROUPS_VERSION } from '../../lib/deskVersion';
import type { Entry } from './types';

const base = {
  kind: 'scry',
  agent: 'search',
  guardedBy: 'deskSupportsSearch',
  since: SEARCH_MIN_GROUPS_VERSION,
} as const;
export const search = {
  matches: {
    ...base,
    path: '/v1/matches/{source}/{scope}/{who}/{since}/{skip}/{count}/{query}',
  },
  status: { ...base, path: '/v1/status' },
} as const satisfies Record<string, Entry>;
