import type { TlawnOAuthProvider, TlawnOAuthStatus } from '../types/hosting';
import type { BotServiceRequest } from '../urbit/virtualBots';
import { harness, httpRequest, pokeRequest, scryRequest } from './requests';
import {
  BadResponseError,
  getClientGeneration,
  getConfiguredShipUrl,
  getCurrentUserId,
} from './urbit';
import { supportsVirtualBots } from './virtualBotsApi';

export type PlanetProvider = Pick<
  TlawnOAuthProvider,
  'id' | 'displayName' | 'scopes' | 'logoUrl'
> & { local?: boolean };

type LocalCatalog = {
  providers: { id: string; name: string; scopes: string }[];
};
type RelayCatalog = { providers: PlanetProvider[] };

// The relay catalog has the same shape as Hosting's catalog. Only show a
// provider if its id names one unambiguous upstream on the planet's proxy.
function supported(id: string) {
  return (
    /^[a-z][a-z0-9-]{0,95}$/.test(id) &&
    ![
      'owner',
      'browser',
      'kernel-browser',
      'mcp',
      'list',
      'self',
      'urbit',
    ].includes(id)
  );
}

function authorizationUrl(value: string) {
  const url = new URL(value);
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;
  const ship = getConfiguredShipUrl() ?? globalThis.location?.origin ?? '';
  if (
    url.username ||
    url.password ||
    !(url.protocol === 'https:' || (local.test(ship) && local.test(value)))
  ) {
    throw new Error('Invalid service sign-in URL');
  }
  return value;
}

// The hosted API targets a provisioned moon. For virtual bots, use the
// owner's existing %oauth HTTP service and the same sign-in UX. No tokens
// or ship credentials pass through a bot, a settings snapshot, or the model.
export function planetServiceClient(owner: string, generation: number) {
  function check() {
    if (
      !supportsVirtualBots() ||
      getClientGeneration() !== generation ||
      getCurrentUserId() !== owner
    ) {
      throw new Error('The active planet changed');
    }
  }

  async function status() {
    check();
    const result = await scryRequest(harness.botOAuth)<TlawnOAuthStatus>({});
    check();
    return result;
  }

  async function providers(): Promise<PlanetProvider[]> {
    check();
    const [local, relay] = await Promise.all([
      httpRequest(harness.oauthProviders)<LocalCatalog>({}),
      httpRequest(harness.oauthRelayProviders)<RelayCatalog>({}).catch(
        (error) => {
          // A self-hosted planet can have its own registrations and no relay.
          if (
            error instanceof BadResponseError &&
            error.status === 503 &&
            error.body.includes('relay not configured')
          )
            return { providers: [] };
          throw error;
        }
      ),
    ]);
    check();
    const catalog = new Map<string, PlanetProvider>();
    for (const { id, name, scopes } of local.providers) {
      if (supported(id))
        catalog.set(id, {
          id,
          displayName:
            name === id
              ? name
                  .split('-')
                  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                  .join(' ')
              : name,
          scopes,
          local: true,
        });
    }
    for (const { id, displayName, logoUrl, scopes } of relay.providers) {
      if (supported(id)) catalog.set(id, { id, displayName, logoUrl, scopes });
    }
    return Array.from(catalog.values());
  }

  async function edit(request: BotServiceRequest) {
    check();
    await pokeRequest(harness.fleetAction)(request);
    check();
  }

  async function start(provider: PlanetProvider, finalRedirectUrl: string) {
    const { id, local } = provider;
    if (!supported(id)) throw new Error('Unsupported service');
    // Reconnecting can change accounts. Never transfer an old grant to
    // the next account, even if it happens to use the same scopes.
    const current = await status();
    if (
      !current.available ||
      current.grants.some((g) => g.provider === id && g.connected && !g.expired)
    ) {
      throw new Error('Service status changed');
    }
    // Reauthorization of an expired account must not widen its audience.
    await edit({
      op: 'release-service',
      provider: id,
      ...(current.grants.some((g) => g.provider === id)
        ? {}
        : { newConnection: true }),
    });
    check();
    const { url } = await httpRequest(harness.oauthAction)<{ url: string }>(
      {},
      {
        body: local
          ? { action: 'connect', id }
          : { action: 'remote-connect', id, 'return-to': finalRedirectUrl },
      }
    );
    check();
    return { authUrl: authorizationUrl(url) };
  }

  async function disconnect(provider: string) {
    if (!supported(provider)) throw new Error('Unsupported service');
    await edit({ op: 'release-service', provider });
    check();
    await httpRequest(harness.oauthAction)(
      {},
      { body: { action: 'disconnect', id: provider } }
    );
    const result = await status();
    if (
      !result.available ||
      result.grants.some((g) => g.provider === provider)
    ) {
      throw new Error('Unconfirmed disconnect');
    }
  }

  return { status, providers, start, disconnect, edit };
}

export type PlanetServiceClient = ReturnType<typeof planetServiceClient>;
