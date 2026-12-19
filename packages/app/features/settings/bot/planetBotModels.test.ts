import type { VirtualBotCatalog } from '@tloncorp/api';
import { expect, it } from 'vitest';

import {
  filterModels,
  initialModel,
  initialProvider,
  modelChoices,
  modelLabel,
  providerName,
} from './planetBotModels';

it('prefers an available default and can use a different connected provider for a new bot', () => {
  const choices = [
    { id: 'openai-device' as const, connected: false },
    { id: 'anthropic' as const, connected: true },
    { id: 'openrouter' as const, connected: true },
  ];
  expect(initialProvider(choices, 'openrouter')).toBe('openrouter');
  expect(initialProvider(choices, 'openai-device')).toBe('anthropic');
  expect(initialProvider(choices.slice(0, 1))).toBe('openai-device');
  expect(initialProvider()).toBe('openai-device');
});

it('distinguishes subscriptions from API billing in the selector', () => {
  expect(providerName('openai-device')).toBe('ChatGPT subscription');
  expect(providerName('openai')).toBe('OpenAI API key');
  expect(providerName('claude-code')).toBe('Claude subscription');
  expect(modelLabel({ id: 'claude-sonnet' })).toBe('Claude Sonnet');
  expect(providerName('anthropic')).toBe('Anthropic API key');
  expect(providerName('xai-device')).toBe('Grok subscription');
  expect(providerName('xai')).toContain('API key');
  expect(providerName('openrouter')).toBe('OpenRouter API key');
});

const catalog: VirtualBotCatalog = {
  provider: 'openai-device',
  owner: '~owner',
  status: 'ready',
  defaultModel: 'model-two',
  models: [
    { id: 'model-one', name: 'First choice' },
    { id: 'model-two', name: 'Second choice' },
  ],
};

it('searches display names and exact model slugs without using the query as a model', () => {
  const models = modelChoices(catalog);
  expect(filterModels(models, ' SECOND   choice ')).toEqual([models[1]]);
  expect(filterModels(models, 'first ONE')).toEqual([models[0]]);
  expect(filterModels(models, 'model-one')).toEqual([models[0]]);
  expect(filterModels(models, 'no-match')).toEqual([]);
  expect(filterModels(models, '  ')).toEqual(models);
  const short = { id: 'model', name: 'First' };
  expect(filterModels([...models, short], 'MODEL')[0]).toBe(short);
  expect(filterModels([...models, short], 'first')[0]).toBe(short);
});
it('uses the display name if available and formats a bare GPT slug', () => {
  expect(modelLabel(catalog.models[0])).toBe('First choice');
  expect(modelLabel({ id: 'gpt-6.3-astra' })).toBe('GPT-6.3 Astra');
  expect(modelLabel({ id: 'unknown-model' })).toBe('unknown-model');
});
it('ignores unusable duplicate and empty entries', () => {
  expect(
    modelChoices({
      ...catalog,
      models: [
        ...catalog.models,
        { id: '' },
        { id: 'model-one', name: 'Duplicate' },
        { id: 'two words' },
      ],
    })
  ).toEqual(catalog.models);
  expect(modelChoices({ ...catalog, status: 'disconnected' })).toEqual([]);
  expect(modelChoices(undefined)).toEqual([]);
});
it('retains retired defaults for existing bots only', () => {
  expect(initialModel('legacy', catalog, catalog.models)).toBe('legacy');
  expect(initialModel(undefined, catalog, catalog.models)).toBe('model-two');
  expect(
    initialModel(
      undefined,
      { ...catalog, defaultModel: 'legacy' },
      catalog.models
    )
  ).toBe('');
  expect(initialModel(undefined, undefined, [])).toBe('');
});
