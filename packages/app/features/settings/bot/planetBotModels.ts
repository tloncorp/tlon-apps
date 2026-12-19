import type {
  BotProvider,
  BotProviderOption,
  TlawnSubscriptionModel,
  VirtualBotCatalog,
} from '@tloncorp/api';

import { getModelName, providerLabel, subscriptionLabel } from './constants';

export const subscriptionSource = 'openai-device' as const;
export function providerName(id: BotProvider) {
  switch (id) {
    case 'basic':
      return 'Tlon Default';
    case 'openai-device':
      return subscriptionLabel('openai');
    case 'claude-code':
      return subscriptionLabel('anthropic');
    case 'anthropic-device':
      return 'Claude (existing connection)';
    case 'xai-device':
      return subscriptionLabel('xai');
    case 'xai':
    case 'anthropic':
    case 'openai':
    case 'openrouter':
      return `${providerLabel(id)} API key`;
    default:
      return 'Unavailable provider';
  }
}

export function initialProvider(
  choices?: BotProviderOption[],
  preferred?: BotProvider
) {
  return (
    choices?.find((item) => item.connected && item.id === preferred)?.id ??
    choices?.find((item) => item.connected)?.id ??
    subscriptionSource
  );
}

// Some providers repeat the slug instead of sending a display name.
export function modelLabel(model: TlawnSubscriptionModel) {
  if (model.id === 'claude-sonnet') return 'Claude Sonnet';
  if (model.id === 'claude-opus') return 'Claude Opus';
  if (model.id === 'claude-haiku') return 'Claude Haiku';
  return model.name && model.name !== model.id
    ? model.name
    : getModelName(model.id);
}

export function modelChoices(catalog?: VirtualBotCatalog) {
  if (catalog?.status !== 'ready') return [];
  const seen = new Set<string>();
  return catalog.models.filter(({ id }) => {
    if (!id || /\s/.test(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function filterModels(models: TlawnSubscriptionModel[], search: string) {
  const term = search.toLowerCase().trim();
  if (!term) return models;
  const query = term.split(/\s+/);
  const matches = models.filter((model) => {
    const text = `${modelLabel(model)} ${model.id}`.toLowerCase();
    return query.every((part) => text.includes(part));
  });
  // Enter should choose a pasted ID even if the current model extends it.
  const exact =
    matches.find((model) => model.id.toLowerCase() === term) ??
    matches.find((model) => modelLabel(model).toLowerCase() === term);
  return exact
    ? [exact, ...matches.filter((model) => model !== exact)]
    : matches;
}

// Keep the saved model even if it is no longer listed. For a new bot,
// suggest the planet default only when it agrees with a live catalog.
export function initialModel(
  saved: string | undefined,
  catalog: VirtualBotCatalog | undefined,
  models: TlawnSubscriptionModel[]
) {
  if (saved !== undefined) return saved;
  if (!models.length || models.some((row) => row.id === catalog?.defaultModel))
    return catalog?.defaultModel ?? '';
  return '';
}
