import type { Entry } from './types';

// %harness is installed alongside this %groups build on an opted-in planet.
// These endpoints describe the local owner, never a remote contact.
export const harness = {
  bots: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots',
    since: '12.6.0',
  },
  botOAuth: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/oauth',
    since: '12.6.0',
  },
  // Independent of the Groups version. Only use the installed MCP desk
  // after Harness confirms both %oauth and %mcp-proxy are available.
  oauthProviders: {
    kind: 'http',
    agent: 'oauth',
    method: 'GET',
    path: '/oauth/api/providers',
    since: '12.2.0',
  },
  oauthRelayProviders: {
    kind: 'http',
    agent: 'oauth',
    method: 'GET',
    path: '/oauth/api/relay-providers',
    since: '12.2.0',
  },
  oauthAction: {
    kind: 'http',
    agent: 'oauth',
    method: 'POST',
    path: '/oauth/api',
    since: '12.2.0',
  },
  botModels: {
    kind: 'subscribe',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/models/{request}',
    since: '12.6.0',
  },
  botProviderModels: {
    kind: 'subscribe',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/models/{provider}/{request}',
    since: '12.6.0',
  },
  botConnection: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/connection/{provider}/{id}',
    since: '12.6.0',
  },
  botIds: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/ids',
    since: '12.6.0',
  },
  botParticipants: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/participants/{host}/{name}',
    since: '12.6.0',
  },
  recentBotDMRuns: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/recent/dm/{bot}/{scope}',
    since: '12.6.0',
  },
  recentBotChatRuns: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/recent/chat/{host}/{name}/{scope}',
    since: '12.6.0',
  },
  botActivity: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/{bot}/activity',
    since: '12.6.0',
  },
  botRun: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/{bot}/activity/{id}',
    since: '12.6.0',
  },
  botFileRevision: {
    kind: 'scry',
    agent: 'harness',
    desk: 'harness',
    path: '/v1/bots/{bot}/files/{id}/{revision}',
    since: '12.6.0',
  },
  fleetAction: {
    kind: 'poke',
    agent: 'harness',
    desk: 'harness',
    mark: 'harness-fleet-1',
    since: '12.6.0',
  },
} as const satisfies Record<string, Entry>;
