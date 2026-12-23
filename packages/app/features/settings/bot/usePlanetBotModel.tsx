import type { BotProvider, VirtualBots } from '@tloncorp/api';
import { useVirtualBotModels } from '@tloncorp/shared/store';
import { useState } from 'react';

import type { SettingsSectionModel } from '../../../ui/components/SettingsList';
import { PlanetModelSelect } from './PlanetModelSelect';
import { PlanetProviderConnect } from './PlanetProviderConnect';
import { PlanetProviderSelect } from './PlanetProviderSelect';
import type { EntryDraft } from './planetBotSections';
import {
  initialModel,
  initialProvider,
  modelChoices,
  modelLabel,
  providerName,
  subscriptionSource,
} from './planetBotModels';

export function usePlanetBotModel(
  data: VirtualBots,
  draft: EntryDraft,
  busy: boolean,
  nickname?: string
) {
  const { owner, providers } = data;
  const editing = draft.kind === 'model';
  const active = editing || draft.kind === 'create';
  const savedProvider = editing
    ? (draft.provider ?? subscriptionSource)
    : undefined;
  const [provider, setProvider] = useState<BotProvider>(
    () => savedProvider ?? initialProvider(providers, data.defaultProvider)
  );
  const [choice, setChoice] = useState<string>();
  const [manual, setManual] = useState(false);
  const [zdr, setZdr] = useState(() =>
    editing ? !!draft.zdr : provider === 'basic'
  );
  const basic = provider === 'basic';
  const supportsZdr = basic || provider === 'openrouter';
  const option = providers?.find((item) => item.id === provider);
  const connected = !providers || option?.connected;
  const {
    catalog: response,
    loading,
    retry,
  } = useVirtualBotModels(owner, active && !!connected && !basic, provider);
  const sections: SettingsSectionModel[] = [];
  const route = providers ? { provider, zdr } : undefined;
  const inactive = { model: '', valid: false, sections, route };
  if (!active) return inactive;

  const change = (next: BotProvider) => {
    if (busy || provider === next) return;
    setProvider(next);
    setChoice(undefined);
    setManual(false);
    setZdr(
      next === savedProvider && editing
        ? !!draft.zdr
        : next === 'basic' || (editing && !!draft.zdr)
    );
  };
  const moved = editing && provider !== savedProvider;
  const footer = moved
    ? `After you save, ${nickname ?? 'this bot'} will send relevant chat history and permitted context to this provider.`
    : editing && nickname
      ? `Changes apply only to ${nickname}.`
      : undefined;
  sections.push(
    providers
      ? {
          key: 'provider',
          rows: [],
          element: (
            <PlanetProviderSelect
              providers={providers}
              value={provider}
              onChange={change}
              disabled={busy}
              description={footer}
            />
          ),
        }
      : {
          key: 'provider',
          title: 'Provider',
          footer,
          rows: [
            {
              key: 'subscription',
              title: providerName(subscriptionSource),
              testID: 'PlanetModelProvider',
            },
          ],
        }
  );
  if (providers && !option) {
    sections.push({
      key: 'missing',
      rows: [
        {
          key: 'unavailable',
          title: 'Choose another provider',
          subtitle: 'This connection is no longer available.',
        },
      ],
    });
    return inactive;
  }
  const catalog = response?.provider === provider ? response : undefined;
  if (
    providers &&
    (!connected || catalog?.status === 'disconnected') &&
    provider !== 'basic'
  ) {
    sections.push({
      key: 'setup',
      rows: [],
      element: (
        <PlanetProviderConnect
          key={`${owner}/${provider}`}
          owner={owner}
          provider={provider}
        />
      ),
    });
    return inactive;
  }
  const models = modelChoices(catalog);
  const saved =
    editing && !moved ? (basic ? 'default' : draft.model) : undefined;
  // Never reuse the previous provider's model, even for a matching slug.
  const suggestion = initialModel(saved, catalog, models);
  const value = basic
    ? 'default'
    : (choice ??
      (providers && saved === undefined && !suggestion
        ? (models[0]?.id ?? '')
        : suggestion));
  const model = value.trim();
  const listed = models.some((item) => item.id === model);
  const custom = !models.length && manual;
  const invalid =
    /\s/.test(model) || new TextEncoder().encode(model).length > 128;
  const changed = !editing || moved || model !== saved || zdr !== !!draft.zdr;
  const valid =
    !busy &&
    !loading &&
    !!model &&
    !invalid &&
    changed &&
    (!providers || !editing || !!draft.revision) &&
    (!zdr || supportsZdr) &&
    (basic ||
      (models.length
        ? listed
        : custom || (!providers && model === catalog?.defaultModel)));
  const note =
    draft.kind === 'create'
      ? 'This bot inherits your global memory. You can grant project access after creation.'
      : undefined;

  if (basic) {
    sections.push({
      key: 'managed',
      title: 'Model',
      footer: note,
      rows: [
        {
          key: 'basic',
          title: 'Tlon Default',
          subtitle: 'Tlon manages this model and its fallbacks.',
        },
      ],
    });
  } else if (models.length) {
    sections.push({
      key: 'model',
      rows: [],
      element: (
        <PlanetModelSelect
          key={provider}
          models={models}
          value={model}
          onChange={setChoice}
          disabled={busy}
          description={
            model && !listed
              ? 'Your saved model is no longer listed. Choose another model to change it.'
              : note
          }
        />
      ),
    });
  } else {
    const message =
      catalog?.status === 'disconnected'
        ? 'Connect ChatGPT in Harness to see available models.'
        : `Couldn’t load the model list for ${providerName(provider)}.`;
    sections.push({
      key: 'model',
      title: 'Model',
      footer: loading
        ? undefined
        : invalid && custom
          ? 'Use a model ID without spaces, up to 128 bytes.'
          : message,
      rows: [
        {
          key: 'model',
          title: loading
            ? 'Loading models…'
            : custom
              ? 'Model ID'
              : model
                ? modelLabel({ id: model })
                : 'No model selected',
          testID: 'BotEditor:model',
          disabled: busy || loading,
          textField:
            custom && !loading
              ? {
                  value,
                  onChangeText: setChoice,
                  placeholder: 'Model ID',
                  capitalization: 'none',
                }
              : undefined,
        },
      ],
    });
    if (!loading) {
      sections.push({
        key: 'catalog-actions',
        footer: note,
        rows: [
          {
            key: 'retry',
            title: 'Retry',
            action: true,
            disabled: busy,
            onPress: retry,
            testID: 'RetryPlanetModels',
          },
          ...(manual
            ? []
            : [
                {
                  key: 'manual',
                  title: 'Enter model ID',
                  action: true,
                  disabled: busy,
                  onPress: () => setManual(true),
                  testID: 'EnterPlanetModel',
                },
              ]),
        ],
      });
    }
  }
  if (providers && (supportsZdr || zdr)) {
    sections.push({
      key: 'privacy',
      title: 'Privacy',
      footer: supportsZdr
        ? 'When required, requests fail if a zero data retention endpoint is unavailable.'
        : 'This provider can’t enforce zero data retention. Turn it off explicitly or choose another provider.',
      rows: [
        {
          key: 'zdr',
          title: 'Require zero data retention',
          disabled: busy,
          toggle: { value: zdr, onValueChange: setZdr },
          testID: 'PlanetModelZdr',
        },
      ],
    });
  }
  return { model, valid, sections, route };
}
