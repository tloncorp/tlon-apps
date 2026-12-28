import type * as api from '@tloncorp/api';

import type {
  SettingsRowModel,
  SettingsSectionModel,
} from '../../ui/components/SettingsList';
import { BASIC_PROVIDER_ID, providerLabel } from '../settings/bot/constants';
import {
  type ModelPickerProvider,
  ZDR_PROVIDER_ID,
  buildDefaultModelSections,
  modelChoiceKey,
} from '../settings/bot/modelPicker';

/** Why the latest read brought no list, and how to read again. */
export interface CatalogFailure {
  message: string;
  onRetry: () => void;
}

/**
 * One provider the bot offers. `models` may be kept from an earlier read
 * while `failure` says the latest one failed.
 */
export type BotModelProvider = Omit<ModelPickerProvider, 'error'> & {
  failure: CatalogFailure | null;
};

/** What the bot can switch the conversation to, as far as it has said. */
export type BotModelCatalog =
  | { kind: 'loading' }
  /** The providers could not be read. */
  | ({ kind: 'failed' } & CatalogFailure)
  | {
      kind: 'offer';
      /** Zero data retention applies to the conversation. */
      zdr: boolean;
      /** The providers it lists, in the bot's order. */
      providers: BotModelProvider[];
      /** The latest read of the offer failed; this one is kept from before. */
      failure: CatalogFailure | null;
    };

const DEFAULT_ROW_KEY = 'default';

export const LINES = {
  custom: 'To use another model, send /model in this chat.',
  loading: 'Loading models…',
  failed: "Couldn't load your models. Try again in a moment.",
  unavailable: "Couldn't list your bot's models. It may need an update.",
  zdrHosted:
    'Zero data retention is on, so only models that support it are listed. Send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that in bot settings affects other chats too.',
  zdrSelfRun:
    'Zero data retention is on, so only models that support it are listed. Send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that on your bot affects other chats too.',
  zdrDefault: 'Not available with zero data retention.',
  noneHosted: 'Add a provider key in bot settings to use other models.',
  noneSelfRun: 'Connect a provider on your bot to use other models.',
  noneZdrHosted:
    'Zero data retention is on, and only OpenRouter models support it. To use other models, add an OpenRouter key in bot settings, or send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that in bot settings affects other chats too.',
  noneZdrSelfRun:
    'Zero data retention is on, and only OpenRouter models support it. To use other models, connect OpenRouter on your bot, or send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that on your bot affects other chats too.',
} as const;

/** Under a provider's list when the bot cut it at its cap. */
export const partialListingLine = (provider: string) =>
  `Showing the first 1,024. Send /models ${provider} all in the chat for the rest.`;

// Shown whole: these carry instructions and the bot's own reasons, which the
// lists otherwise cut after a few lines.
const note = (key: string, title: string): SettingsSectionModel => ({
  key,
  rows: [{ key, title, expanded: true }],
});

const failureSection = (
  key: string,
  failure: CatalogFailure,
  title?: string
): SettingsSectionModel => ({
  key,
  title,
  rows: [
    { key: `${key}:line`, title: failure.message, expanded: true },
    retryRow(`${key}:retry`, failure.onRetry),
  ],
});

const retryRow = (key: string, onRetry: () => void): SettingsRowModel => ({
  key,
  title: 'Retry',
  action: true,
  onPress: onRetry,
});

/**
 * The sheet's list: the bot's default first, then what the bot offers. A
 * conversation that follows the default has its checkmark on the default
 * row; one that is pinned has its model, checked, right under it, and not
 * again in its provider's list, so it is in view however long the lists or
 * whatever the search. While a change is out, the tapped row says so and no
 * model can be tapped.
 */
export function buildBotModelSheetSections({
  pinned,
  pinnedLabel,
  defaultLabel,
  defaultProvider,
  catalog,
  hosted,
  custom,
  recommendedRank,
  zdrPrices,
  search,
  expandedProviders,
  changing,
  status,
  onSelect,
  onExpand,
  botSettings,
}: {
  pinned: api.StewardModelChoice | null;
  /** The pinned model's name for when no listing has it. */
  pinnedLabel?: string;
  defaultLabel: string;
  /** The provider of the bot's default model. */
  defaultProvider: string;
  catalog: BotModelCatalog;
  /** The bot is the user's hosted bot, whose keys are set in bot settings. */
  hosted: boolean;
  /** The conversation runs on a custom endpoint, which the bot cannot list. */
  custom: boolean;
  /** Hosting's ranking, when a screen has already read it. */
  recommendedRank: ReadonlyMap<string, number>;
  /**
   * Prices of models under zero data retention, from Hosting's endpoint list
   * when a screen has already read it. A model's own price can differ from
   * its eligible endpoint's, so none is shown without it.
   */
  zdrPrices: ReadonlyMap<string, number>;
  search: string;
  expandedProviders: ReadonlySet<string>;
  /** The row whose change is out. */
  changing: string | null;
  /** Why the last change failed. */
  status: string | null;
  onSelect: (choice: api.StewardModelChoice | null, rowKey: string) => void;
  onExpand: (provider: string) => void;
  /** Opens bot settings; `external` when that is a page outside the app. */
  botSettings: { onPress: () => void; external: boolean };
}): SettingsSectionModel[] {
  const pinnedKey = pinned ? modelChoiceKey(pinned) : null;
  // The checked row can't be picked again, but it is the choice, not an
  // unavailable one, so it keeps full contrast.
  const settle = (row: SettingsRowModel): SettingsRowModel =>
    row.onPress
      ? {
          ...row,
          title: row.key === changing ? 'Changing…' : row.title,
          disabled: row.disabled || changing !== null || row.key === pinnedKey,
          ...(row.selected ? { fullContrast: true } : {}),
        }
      : row;

  // Providers with something to list. One with nothing but its failure is
  // drawn below, not by the picker, which would hide it while a search is
  // typed.
  const listed =
    catalog.kind === 'offer'
      ? catalog.providers.filter(
          (provider) => !(provider.failure && provider.models.length === 0)
        )
      : [];
  const zdr = catalog.kind === 'offer' && catalog.zdr;
  // Under zero data retention the bot lists only eligible models.
  const eligible = zdr
    ? new Set(listed.flatMap((provider) => provider.models.map((m) => m.id)))
    : new Set<string>();
  const pickerProviders = (providers: BotModelProvider[]) =>
    providers.map(({ failure: _, ...provider }) => ({
      ...provider,
      error: null,
    }));
  const pickerSections = (
    providers: BotModelProvider[],
    query: string,
    selection: api.StewardModelChoice | null = null
  ) =>
    buildDefaultModelSections({
      providers: pickerProviders(providers),
      selection,
      search: query,
      expandedProviders,
      recommendedRank,
      zdr: {
        enabled: zdr,
        loading: false,
        error: null,
        modelIds: eligible,
        prices: zdrPrices,
      },
      onSelect: (provider, model) =>
        onSelect({ provider, model }, modelChoiceKey({ provider, model })),
      onExpand,
    });

  // The pinned model as its provider lists it. The picker takes any model of
  // Basic's for the one the bot runs there, so this does too.
  const pinnedProvider = pinned
    ? listed.find((provider) => provider.id === pinned.provider)
    : undefined;
  const pinnedModel =
    pinned &&
    pinnedProvider?.models.find(
      (model) =>
        pinned.provider === BASIC_PROVIDER_ID || model.id === pinned.model
    );
  const query = search.trim().toLowerCase();
  // A pinned model no listing has, named as the trigger names it.
  const unlistedRow =
    pinned && !pinnedModel
      ? {
          title: pinnedLabel ?? pinned.model,
          subtitle: providerLabel(pinned.provider),
        }
      : undefined;
  // Without a search the pinned model is left out of its provider's list, so
  // its collapse counts the rest. In a search it is a result like the others:
  // the picker matches it, and it is lifted out of its section to the top.
  let found: Omit<SettingsRowModel, 'key'> | undefined;
  let models: SettingsSectionModel[];
  let liftedFooter: string | undefined;
  if (!query) {
    found =
      unlistedRow ??
      (pinnedProvider && pinnedModel
        ? pickerSections(
            [{ ...pinnedProvider, models: [pinnedModel], note: undefined }],
            ''
          )[0].rows[0]
        : undefined);
    const unpinned = listed.flatMap((provider) => {
      if (provider !== pinnedProvider || !pinnedModel) return [provider];
      const rest = provider.models.filter((model) => model !== pinnedModel);
      return rest.length > 0 ? [{ ...provider, models: rest }] : [];
    });
    models = unpinned.length === 0 ? [] : pickerSections(unpinned, '');
  } else {
    models =
      listed.length === 0
        ? []
        : pickerSections(listed, search, pinnedModel ? pinned : null);
    if (pinnedModel) {
      models = models.flatMap((section) => {
        if (section.key !== `provider:${pinned!.provider}`) return [section];
        const index = section.rows.findIndex((row) => row.selected);
        if (index < 0) return [section];
        found = section.rows[index];
        const rest = section.rows.filter((_, other) => other !== index);
        if (rest.length > 0) return [{ ...section, rows: rest }];
        // Its section held only it: the section's line goes with it.
        liftedFooter = section.footer;
        return [];
      });
    } else if (
      unlistedRow &&
      [unlistedRow.title, pinned!.model, unlistedRow.subtitle].some((value) =>
        value.toLowerCase().includes(query)
      )
    ) {
      found = unlistedRow;
    }
    if (found) {
      models = models.filter((section) => section.key !== 'empty');
    }
  }
  const pinnedRow: SettingsRowModel[] =
    pinned && pinnedKey && found
      ? [
          settle({
            ...found,
            key: pinnedKey,
            selected: true,
            onPress: () => onSelect(pinned, pinnedKey),
          }),
        ]
      : [];

  // The bot refuses to return a conversation under zero data retention to a
  // default it would not route through OpenRouter; Basic's route is.
  const defaultRefused =
    zdr &&
    pinned !== null &&
    defaultProvider !== ZDR_PROVIDER_ID &&
    defaultProvider !== BASIC_PROVIDER_ID;
  const head: SettingsSectionModel[] = [
    ...(status ? [note('status', status)] : []),
    {
      key: 'default',
      rows: [
        settle({
          key: DEFAULT_ROW_KEY,
          title: 'Use bot default',
          subtitle: defaultRefused ? LINES.zdrDefault : defaultLabel,
          selected: pinned === null,
          disabled: pinned === null || defaultRefused,
          onPress: () => onSelect(null, DEFAULT_ROW_KEY),
        }),
        ...pinnedRow,
      ],
      footer: liftedFooter,
    },
  ];
  const tail = custom ? [note('custom', LINES.custom)] : [];

  switch (catalog.kind) {
    case 'loading':
      return [...head, note('loading', LINES.loading), ...tail];
    case 'failed': {
      const failed = failureSection('failed', catalog);
      return [...head, { ...failed, rows: failed.rows.map(settle) }, ...tail];
    }
  }

  const { providers } = catalog;
  const offerFailure = catalog.failure
    ? [failureSection('failed', catalog.failure)].map((section) => ({
        ...section,
        rows: section.rows.map(settle),
      }))
    : [];
  if (providers.length === 0) {
    if (custom) return [...head, ...offerFailure, ...tail];
    if (!hosted) {
      return [
        ...head,
        ...offerFailure,
        note('none', zdr ? LINES.noneZdrSelfRun : LINES.noneSelfRun),
      ];
    }
    return [
      ...head,
      ...offerFailure,
      {
        key: 'none',
        rows: [
          {
            key: 'none',
            title: zdr ? LINES.noneZdrHosted : LINES.noneHosted,
            expanded: true,
            onPress: botSettings.onPress,
            accessory: botSettings.external ? 'external' : undefined,
          },
        ],
      },
    ];
  }

  // Each provider's failure goes under its models, or where they would be.
  const body: SettingsSectionModel[] = [];
  let next = 0;
  for (const provider of providers) {
    const own = models.findIndex(
      (section) => section.key === `provider:${provider.id}`
    );
    if (own >= 0) {
      body.push(...models.slice(next, own + 1));
      next = own + 1;
    }
    if (provider.failure) {
      body.push(
        failureSection(
          `${provider.id}:failed`,
          provider.failure,
          own >= 0 ? undefined : provider.label
        )
      );
    }
  }
  body.push(...models.slice(next));

  return [
    ...head,
    ...offerFailure,
    ...(zdr ? [note('zdr', hosted ? LINES.zdrHosted : LINES.zdrSelfRun)] : []),
    ...body.map((section) => ({
      ...section,
      rows: section.rows.map(settle),
    })),
    ...tail,
  ];
}

const UNCONFIRMED_LINE =
  "Couldn't confirm the model change. Check the model shown here in a moment.";

/** The one line the sheet shows when a change fails. */
export function failureLine(
  failure:
    | Extract<api.StewardModelEditResult, { type: 'error' }>
    | api.StewardModelEditError
): string {
  if ('reason' in failure) {
    return failure.reason === 'nack'
      ? "Couldn't reach your bot."
      : UNCONFIRMED_LINE;
  }
  switch (failure.errorType) {
    case 'refused':
    case 'invalid':
      return failure.message || 'Your bot refused the change.';
    case 'harness-offline':
      return "Your bot isn't running right now.";
    case 'unsupported':
      return "Your bot didn't accept the change. It may need an update.";
    case 'expired':
      return UNCONFIRMED_LINE;
  }
}
