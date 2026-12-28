import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useIsWindowNarrow } from '@tloncorp/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { RootStackParamList } from '../../navigation/types';
import { ShipPickerSheet, useCalm, useContactIndex } from '../../ui';
import {
  type SettingsSectionModel,
  SettingsListScreenView,
  contactSettingsRow,
} from '../../ui/components/SettingsList';
import {
  BASIC_DEFAULT_MODEL,
  BASIC_PROVIDER_ID,
  MAX_VISIBLE_MODELS,
  PROVIDER_OPTIONS,
  getBasicModelLabel,
} from './bot/constants';
import {
  ChannelRuleDraft,
  formatChannelHost,
  formatShipList,
  getErrorMessage,
  getGroupChannelRuleKeys,
  getModelDisplayName,
  normalizeShip,
  normalizeShipList,
  parseChannelRuleKey,
  resolveGroupForChannel,
} from './bot/helpers';
import {
  useAllProviderModels,
  useBotGroupMembership,
  useHarnessChannelPolicy,
  useBotSettingsQueries,
} from './bot/useBotSettingsData';
import { harnessChannelLabel } from './bot/harnessChannels';
import {
  useBotSettingsDraft,
  useSyncBotSettingsDraft,
} from './bot/useBotSettingsDraft';

type Props = NativeStackScreenProps<
  RootStackParamList,
  'BotChannelRuleSettings'
>;

const ACCESS_MODES: {
  id: 'open' | 'allowlist';
  label: string;
  description: string;
}[] = [
  { id: 'open', label: 'Open', description: 'Anyone in the channel can chat' },
  {
    id: 'allowlist',
    label: 'Allowlist only',
    description: 'Authorized users only',
  },
];

export function BotChannelRuleSettingsScreen(props: Props) {
  const {
    channelKey,
    channelLabel,
    groupJoined: initialGroupJoined,
  } = props.route.params;
  const isWindowNarrow = useIsWindowNarrow();
  const queries = useBotSettingsQueries();
  const harness = useHarnessChannelPolicy(queries);
  // Sync the draft from the server before editing: a restored stack / deep link
  // can mount this per-channel screen without the list having initialized the
  // store, and enabling this channel from an empty draft would drop the rest of
  // the chat settings on save. Gate edits until the draft is scoped and ready.
  useSyncBotSettingsDraft(queries);
  const draft = useBotSettingsDraft();
  const ready = draft.initialized && draft.scopeKey === queries.ship;
  const allProviderModels = useAllProviderModels(
    queries.providerConfig,
    queries.llmAuthStatusQuery.data
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const contactIndex = useContactIndex();
  const { disableNicknames } = useCalm();

  // The route's groupJoined was computed for the ship active at navigation. If
  // the desktop drawer keeps this screen mounted across a ship switch, that
  // value is stale for the new ship, so stop trusting it and let membership be
  // re-derived for the new ship. (Only drop it on a genuine
  // ship→ship transition, not the initial resolve.)
  // Remember the rule as it was when the channel was last disabled, so a
  // canceling off→on toggle restores the exact settings (allowlist, mode, model
  // override) the user had — including unsaved edits — instead of resetting to
  // the default allowlist. Reset when the channel param or ship changes (below).
  const disabledRuleRef = useRef<ChannelRuleDraft | undefined>(undefined);

  const [routeGroupJoined, setRouteGroupJoined] = useState(initialGroupJoined);
  const shipRef = useRef(queries.ship);
  useEffect(() => {
    if (shipRef.current && queries.ship && shipRef.current !== queries.ship) {
      setRouteGroupJoined(false);
      // The pre-disable snapshot belongs to the previous ship; drop it so
      // re-enabling on the new ship doesn't copy the old ship's rule.
      disabledRuleRef.current = undefined;
    }
    shipRef.current = queries.ship;
  }, [queries.ship]);

  // The desktop settings drawer keeps this screen mounted across channel
  // switches; clear per-channel input state when the channel param changes so
  // an open picker or a half-typed search doesn't leak into another channel's editor.
  // Also re-seed routeGroupJoined from the new channel's route param, or the
  // previous channel's membership value would bypass the read-only guard for a
  // group the bot may not have joined.
  useEffect(() => {
    setPickerOpen(false);
    setModelSearch('');
    setValidationError(null);
    disabledRuleRef.current = undefined;
    setRouteGroupJoined(initialGroupJoined);
  }, [channelKey, initialGroupJoined]);

  const rule = draft.draft.chat.channelRuleDrafts[channelKey];
  const baselineRule = draft.baseline.chat.channelRuleDrafts[channelKey];
  // Once a disable is applied (the channel leaves the saved baseline), forget
  // the pre-disable snapshot — otherwise re-enabling later (screen still mounted
  // in the drawer) would restore the stale rule instead of the current default.
  useEffect(() => {
    if (!baselineRule) disabledRuleRef.current = undefined;
  }, [baselineRule]);

  const currentRule: ChannelRuleDraft = useMemo(
    () => rule ?? { mode: 'open', allowedShips: '' },
    [rule]
  );

  // Membership can change while this screen is open (a Join completing on the
  // rules screen, a kick), so derive it live, the same way the rules screen
  // does for the whole group.
  const channelGroup = useMemo(() => {
    const parsed = parseChannelRuleKey(channelKey);
    const channels = queries.channelsQuery.data;
    if (!parsed || !channels) return null;
    const group = resolveGroupForChannel(
      channels,
      parsed.host,
      parsed.channelId
    );
    if (!group) return null;
    // Rules saved or pending anywhere in the group, as on the rules screen.
    const hasRules = [
      draft.baseline.chat.channelRuleDrafts,
      draft.draft.chat.channelRuleDrafts,
    ].some(
      (rules) =>
        getGroupChannelRuleKeys(channels, parsed.host, group, rules).length > 0
    );
    return {
      host: parsed.host,
      group,
      id: `${formatChannelHost(parsed.host)}/${group}`,
      hasRules,
    };
  }, [
    channelKey,
    draft.baseline.chat.channelRuleDrafts,
    draft.draft.chat.channelRuleDrafts,
    queries.channelsQuery.data,
  ]);
  const verifyGroupIds = useMemo(
    () => (channelGroup?.hasRules ? [channelGroup.id] : []),
    [channelGroup]
  );
  const { getMembership } = useBotGroupMembership(queries, verifyGroupIds);
  const membership = channelGroup
    ? getMembership(
        channelGroup.host,
        channelGroup.group,
        channelGroup.hasRules
      )
    : 'unknown';
  // Until membership resolves (or for a channel no listed group contains), keep
  // the value captured at navigation time rather than flipping a joined
  // channel to read-only.
  const groupJoined =
    membership === 'unknown' ? routeGroupJoined : membership === 'member';
  const groupDeparted = membership === 'departed';
  const readOnly = !groupJoined;
  // The access-mode, allowlist, and model controls only make sense once the
  // channel has a rule. Disable them (and no-op patch) while it's off so
  // merely inspecting a disabled channel can't create a rule and silently
  // enable Tlonbot in it.
  const controlsDisabled = readOnly || !rule;
  // A paused rule in a group the bot has left can still be switched off (and
  // back on to its saved state before applying), but never newly created.
  const switchDisabled =
    readOnly && !(groupDeparted && Boolean(rule ?? baselineRule));

  const availableProviders = useMemo(
    () =>
      PROVIDER_OPTIONS.filter((provider) =>
        allProviderModels.providers.includes(provider.id)
      ),
    [allProviderModels.providers]
  );
  const hasCustomProviderKey = availableProviders.some(
    (provider) => provider.id !== BASIC_PROVIDER_ID
  );
  const isCustomModel = Boolean(currentRule.modelOverrideProvider);

  const setRule = useCallback(
    (nextRule: ChannelRuleDraft | undefined) => {
      if (!ready) return;
      draft.commitDraft((current) => {
        const channelRuleDrafts = { ...current.chat.channelRuleDrafts };
        if (nextRule) {
          // Store empty override fields as absent so "Default model" (the
          // absence of an override) compares equal to a never-set baseline.
          const normalized: ChannelRuleDraft = {
            mode: nextRule.mode,
            allowedShips: nextRule.allowedShips,
          };
          if (nextRule.modelOverrideProvider) {
            normalized.modelOverrideProvider = nextRule.modelOverrideProvider;
          }
          if (nextRule.modelOverride) {
            normalized.modelOverride = nextRule.modelOverride;
          }
          channelRuleDrafts[channelKey] = normalized;
        } else {
          delete channelRuleDrafts[channelKey];
        }
        return {
          ...current,
          chat: { ...current.chat, channelRuleDrafts },
        };
      });
    },
    [draft, channelKey, ready]
  );

  const patch = useCallback(
    (next: Partial<ChannelRuleDraft>) => {
      // Never create a rule from a subordinate control — only the enable
      // switch may bring a channel's rule into existence.
      if (!rule) return;
      setRule({ ...currentRule, ...next });
    },
    [rule, setRule, currentRule]
  );

  const handleBack = useCallback(() => {
    if (
      rule?.modelOverrideProvider &&
      rule.modelOverrideProvider !== BASIC_PROVIDER_ID &&
      !rule.modelOverride
    ) {
      setValidationError('Select a model for this channel before leaving.');
      return;
    }
    props.navigation.goBack();
  }, [rule, props.navigation]);

  // The rule always carries an explicit allowlist (a newly-enabled channel is
  // seeded with a snapshot of the current defaults); show and edit that list.
  const allowedShips = useMemo(
    () => normalizeShipList(currentRule.allowedShips),
    [currentRule.allowedShips]
  );

  const addShip = useCallback(
    (shipId: string) => {
      setPickerOpen(false);
      const ship = normalizeShip(shipId);
      if (ship && !allowedShips.includes(ship)) {
        patch({ allowedShips: formatShipList([...allowedShips, ship]) });
      }
    },
    [allowedShips, patch]
  );

  const removeShip = useCallback(
    (ship: string) => {
      patch({
        allowedShips: formatShipList(
          allowedShips.filter((entry) => entry !== ship)
        ),
      });
    },
    [allowedShips, patch]
  );

  const overrideProvider = currentRule.modelOverrideProvider || '';
  const overrideModelsLoading = Boolean(
    allProviderModels.loading[overrideProvider]
  );
  const overrideModelsError = allProviderModels.errors[overrideProvider];
  const normalizedModelSearch = modelSearch.trim().toLowerCase();
  const { visible: filteredOverrideModels, hidden: hiddenOverrideModelCount } =
    useMemo(() => {
      const overrideModels = allProviderModels.models[overrideProvider] ?? [];
      const matches = normalizedModelSearch
        ? overrideModels.filter((model) =>
            [getModelDisplayName(model), model.id].some((value) =>
              value.toLowerCase().includes(normalizedModelSearch)
            )
          )
        : overrideModels;
      return {
        visible: matches.slice(0, MAX_VISIBLE_MODELS),
        hidden: Math.max(0, matches.length - MAX_VISIBLE_MODELS),
      };
    }, [allProviderModels.models, overrideProvider, normalizedModelSearch]);

  const toggleRule = (checked: boolean) => {
    setValidationError(null);
    if (!checked) {
      // Stash the current settings so re-enabling can restore them rather
      // than discarding an allowlist/override on a cancel.
      disabledRuleRef.current = rule;
      setRule(undefined);
      return;
    }
    // Restore the just-disabled rule (unsaved edits included), then the saved
    // rule for an already-configured channel; a genuinely new channel is
    // seeded with an explicit snapshot of the current default authorized
    // ships (editable from there).
    setRule(
      rule ??
        disabledRuleRef.current ??
        baselineRule ?? {
          mode: 'allowlist',
          allowedShips: draft.draft.chat.defaultAuthorizedShips,
        }
    );
  };

  const chooseCustomModel = () => {
    // Already on a custom override — re-tapping shouldn't reset it to the
    // first provider and clear the chosen model.
    if (isCustomModel) return;
    const provider =
      availableProviders.find((option) => option.id !== BASIC_PROVIDER_ID)
        ?.id ||
      availableProviders[0]?.id ||
      BASIC_PROVIDER_ID;
    patch({
      modelOverrideProvider: provider,
      modelOverride: provider === BASIC_PROVIDER_ID ? BASIC_DEFAULT_MODEL : '',
    });
  };

  const modelStatus = overrideModelsLoading
    ? 'Loading models…'
    : overrideModelsError
      ? (getErrorMessage(overrideModelsError) ?? 'Unable to load models.')
      : filteredOverrideModels.length === 0
        ? 'No models found.'
        : null;

  const sections: SettingsSectionModel[] = [
    {
      key: 'enable',
      footer: groupDeparted
        ? 'Sato is no longer in this workspace, so this channel is paused. Join again from Channel rules to resume it.'
        : !groupJoined
          ? 'Join this workspace to enable Sato in this channel.'
          : typeof harness === 'object' && harness?.enabled
            ? 'Turning off an existing rule stops replies to others here. Sato may still respond to you, even without a mention.'
            : undefined,
      rows: [
        {
          key: 'enable',
          title: harness ? 'Use a channel rule' : 'Enable Sato here',
          subtitle:
            groupDeparted && rule
              ? 'Paused'
              : harness
                ? harnessChannelLabel(
                    harness,
                    channelKey,
                    Boolean(rule),
                    Boolean(baselineRule),
                    membership
                  )
                : rule
                  ? 'Listening for prompts'
                  : 'Sato will ignore this channel',
          disabled: switchDisabled,
          toggle: { value: Boolean(rule), onValueChange: toggleRule },
        },
      ],
    },
    {
      key: 'mode',
      title: 'Access mode',
      rows: ACCESS_MODES.map((mode) => ({
        key: mode.id,
        title: mode.label,
        subtitle: mode.description,
        selected: (!harness || Boolean(rule)) && currentRule.mode === mode.id,
        disabled: controlsDisabled,
        onPress: () => patch({ mode: mode.id }),
      })),
    },
    ...(currentRule.mode === 'allowlist'
      ? [
          {
            key: 'allowed',
            title: 'Allowed users',
            footer: 'Only these users can invoke Sato in this channel.',
            rows: [
              ...allowedShips.map((ship) => ({
                ...contactSettingsRow(
                  ship,
                  contactIndex?.[ship],
                  disableNicknames
                ),
                disabled: controlsDisabled,
                trailingAction: {
                  key: 'remove',
                  title: 'Remove',
                  destructive: true,
                  onPress: () => removeShip(ship),
                },
              })),
              {
                key: 'add',
                title: 'Add user…',
                action: true,
                disabled: controlsDisabled,
                onPress: () => setPickerOpen(true),
              },
            ],
          },
        ]
      : []),
    {
      key: 'model',
      title: 'Model',
      footer: !hasCustomProviderKey
        ? 'Add an API key in Bot settings to use a custom model here.'
        : undefined,
      rows: [
        {
          key: 'default',
          title: 'Default model',
          subtitle: 'Inherit from setup',
          selected: !isCustomModel,
          disabled: controlsDisabled,
          onPress: () => {
            setValidationError(null);
            patch({ modelOverrideProvider: '', modelOverride: '' });
          },
        },
        {
          key: 'custom',
          title: 'Custom model',
          subtitle: 'Override for this channel',
          selected: isCustomModel,
          disabled: controlsDisabled || !hasCustomProviderKey,
          onPress: chooseCustomModel,
        },
      ],
    },
    ...(isCustomModel
      ? [
          {
            key: 'provider',
            title: 'Provider',
            footer:
              overrideProvider === BASIC_PROVIDER_ID
                ? getBasicModelLabel(queries.providerConfig)
                : undefined,
            rows: availableProviders.map((provider) => ({
              key: provider.id,
              title: provider.label,
              selected: overrideProvider === provider.id,
              disabled: controlsDisabled,
              onPress: () => {
                // Re-choosing the current provider must not clear the
                // already-selected override model.
                if (provider.id === overrideProvider) return;
                setValidationError(null);
                patch({
                  modelOverrideProvider: provider.id,
                  modelOverride:
                    provider.id === BASIC_PROVIDER_ID
                      ? BASIC_DEFAULT_MODEL
                      : '',
                });
              },
            })),
          },
        ]
      : []),
    ...(isCustomModel && overrideProvider !== BASIC_PROVIDER_ID
      ? [
          {
            key: 'models',
            title: 'Custom model',
            footer:
              validationError ??
              (hiddenOverrideModelCount > 0
                ? `${hiddenOverrideModelCount} more — refine your search to see them.`
                : undefined),
            rows: [
              {
                key: 'search',
                title: 'Search models',
                disabled: controlsDisabled,
                textField: {
                  value: modelSearch,
                  onChangeText: setModelSearch,
                  placeholder: 'Search models',
                },
              },
              ...(modelStatus
                ? [{ key: 'status', title: modelStatus }]
                : filteredOverrideModels.map((model) => ({
                    key: model.id,
                    title: getModelDisplayName(model),
                    subtitle: model.id,
                    selected: currentRule.modelOverride === model.id,
                    disabled: controlsDisabled,
                    onPress: () => {
                      setValidationError(null);
                      patch({ modelOverride: model.id });
                    },
                  }))),
            ],
          },
        ]
      : []),
    {
      key: 'reset',
      rows: [
        {
          key: 'reset',
          title: 'Reset to defaults',
          action: true,
          destructive: true,
          disabled: controlsDisabled,
          onPress: () => {
            setValidationError(null);
            // Reset to an allowlist of the current default authorized ships
            // (an explicit snapshot) and drop any model override — not open,
            // which would widen the channel to every member.
            setRule({
              mode: 'allowlist',
              allowedShips: draft.draft.chat.defaultAuthorizedShips,
            });
          },
        },
      ],
    },
  ];

  return (
    <SettingsListScreenView
      // The channel's name alone doesn't say whose rule this is, and phones
      // don't show a header subtitle.
      title={channelLabel ? `Sato in ${channelLabel}` : 'Sato channel rule'}
      sections={sections}
      // Opened from the channel rules list, so wide windows need the way
      // back too (it also checks a half-set custom model).
      onBackPressed={handleBack}
      showsBackOnWideWindows
      loading={!ready}
      useHorizontalTitleLayout={!isWindowNarrow}
    >
      <ShipPickerSheet
        open={ready && pickerOpen}
        onOpenChange={setPickerOpen}
        subtitle="Select a contact or enter any @p to allow in this channel."
        disabledIds={allowedShips}
        onSelect={addShip}
      />
    </SettingsListScreenView>
  );
}
