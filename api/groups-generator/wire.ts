import type * as G from '../../packages/api/src/urbit/groups';
import type * as N from '../../packages/api/src/urbit/negotiation';
import type { PokePayloads } from '../../packages/api/src/client/requests/payloads';
import type { groups } from '../../packages/api/src/client/requests/groups';

type Entry = (typeof groups)[keyof typeof groups];
type Mark = Extract<Entry, { kind: 'poke' }>['mark'] | 'ui-action';

// Export the reachable schema graph, including each registered poke's payload.
export interface GroupsContract {
  pokes: { [K in Mark]: PokePayloads[K] };
  legacyGroup: G.Group;
  legacyUpdate: G.GroupUpdate;
  gangs: G.Gangs;
  create: G.GroupCreateThreadInput;
  group: G.GroupV11;
  groups: G.GroupsV11;
  seats: G.GroupSeatsPage;
  updates: G.GroupResponse;
  foreigns: G.Foreigns;
  preview: G.GroupPreview;
  index: G.GroupIndex;
  channel: G.ChannelPreview;
  status: N.MatchingResponse;
  notify: N.MatchingEvent;
}
