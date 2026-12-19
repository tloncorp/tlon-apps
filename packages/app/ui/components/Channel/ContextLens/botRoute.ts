import type { BotProvider, BotRunRoute } from '@tloncorp/api';

// These labels describe a historical dispatch. Do not read current bot
// settings, infer an account from a model name or display an endpoint.
const providerLabels: Record<BotProvider, string> = {
  'openai-device': 'ChatGPT',
  'xai-device': 'Grok',
  'claude-code': 'Claude Code',
  'anthropic-device': 'Claude',
  openai: 'OpenAI API',
  anthropic: 'Anthropic API',
  openrouter: 'OpenRouter',
  xai: 'xAI API',
  basic: 'Tlon Default',
};

export function botRouteLabel(route?: BotRunRoute | null, compact = false) {
  if (
    !route ||
    typeof route.provider !== 'string' ||
    !Object.hasOwn(providerLabels, route.provider) ||
    typeof route.model !== 'string' ||
    !route.model.length ||
    route.model.length > 128 ||
    Array.from(route.model).some(
      (char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127
    )
  )
    return null;
  const label = providerLabels[route.provider];
  return compact ? label : `${label} · ${route.model}`;
}
