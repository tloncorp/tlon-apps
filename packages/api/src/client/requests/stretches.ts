import type { Entry } from './types';

export const stretches = {
  feed: {
    kind: 'scry',
    agent: 'stretches',
    path: '/v1/feed/{host}/{name}/{count}/{before}',
    since: '12.6.0',
    guardedBy: 'deskSupportsStretches',
  },
  range: {
    kind: 'scry',
    agent: 'stretches',
    path: '/v1/range/{host}/{name}/{from}/{to}',
    since: '12.6.0',
    guardedBy: 'deskSupportsStretches',
  },
  open: {
    kind: 'scry',
    agent: 'stretches',
    path: '/v1/open/{host}/{name}',
    since: '12.6.0',
    guardedBy: 'deskSupportsStretches',
  },
  updates: {
    kind: 'subscribe',
    agent: 'stretches',
    path: '/v1',
    since: '12.6.0',
    guardedBy: 'deskSupportsStretches',
  },
} as const satisfies Record<string, Entry>;
