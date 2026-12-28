import { useQuery } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import * as store from '@tloncorp/shared/store';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { XStack } from 'tamagui';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { useRootNavigation } from '../../navigation/utils';
import { ActionSheet } from '../../ui/components/ActionSheet';
import { SEARCH_INPUT_PROPS } from '../../ui/components/ForwardChannelSelector';
import { SearchBar } from '../../ui/components/SearchBar';
import {
  SETTINGS_LIST_COLUMN_WIDTH,
  SettingsList,
} from '../../ui/components/SettingsList';
import { openExternalBotSettings } from '../../utils/botSettings';
import { prepareOpenRouterMetadata } from '../settings/bot/modelPicker';
import {
  openRouterRecommendedModelsQuery,
  openRouterZdrEndpointsQuery,
  useBotSettingsIds,
} from '../settings/bot/useBotSettingsData';
import {
  type BotModelCatalog,
  buildBotModelSheetSections,
} from './botModelSheetSections';
import { nameToRemember, useRememberListedNames } from './rememberedModelNames';
import { useBotModelCatalog } from './useBotModelCatalog';
import { type BotModel, modelLabel } from './useBotModel';
import type { ModelChange } from './useModelChange';

/**
 * Hosting's OpenRouter metadata if Bot settings has already read it on this
 * device: its ranking, and the prices of eligible endpoints under zero data
 * retention. Never fetched here.
 */
function useCachedOpenRouterMetadata() {
  const { hostingUserId } = useBotSettingsIds();
  const recommended = useQuery({
    ...openRouterRecommendedModelsQuery(hostingUserId),
    enabled: false,
  }).data;
  const zdrEndpoints = useQuery({
    ...openRouterZdrEndpointsQuery(hostingUserId),
    enabled: false,
  }).data;
  return useMemo(
    () =>
      prepareOpenRouterMetadata(
        (hostingUserId && recommended) || [],
        (hostingUserId && zdrEndpoints) || []
      ),
    [hostingUserId, recommended, zdrEndpoints]
  );
}

/**
 * The sheet a bot chat's model trigger opens. Its models come from the bot,
 * on every platform and for every kind of bot.
 */
export function BotModelSheet({
  model,
  change,
  providerConfig,
  onClose,
}: {
  model: BotModel;
  change: ModelChange;
  /** Hosting's provider config if a screen has read it, for Basic's label. */
  providerConfig?: api.TlawnProviderConfigInfo;
  onClose: () => void;
}) {
  const currentUserId = useCurrentUserId();
  const ownBot = store.useOwnBot(currentUserId);
  const hosted =
    ownBot.hasHostedBot &&
    ownBot.botId !== null &&
    api.preSig(ownBot.botId) === model.bot;
  const { catalog, models } = useBotModelCatalog({
    bot: model.bot,
    address: model.address,
    enabled: store.useDeskSupportsBotModels() === true,
  });
  // Once the list names the conversation's model or the default, the name is
  // remembered for the composer's caption.
  useRememberListedNames(model, models);
  // A pick is remembered by the title its row shows now, should the list
  // change before the bot accepts it.
  const changeOnSelect = change.onSelect;
  const onSelect = useCallback(
    (choice: api.StewardModelChoice | null, rowKey: string) =>
      void changeOnSelect(
        choice,
        rowKey,
        choice ? nameToRemember(choice, models) : undefined
      ),
    [changeOnSelect, models]
  );
  const metadata = useCachedOpenRouterMetadata();
  const { navigateToBotSettings } = useRootNavigation();
  const openBotSettings = useCallback(() => {
    onClose();
    if (Platform.OS === 'web') {
      openExternalBotSettings();
    } else {
      navigateToBotSettings();
    }
  }, [navigateToBotSettings, onClose]);

  return (
    <BotModelSheetView
      onClose={onClose}
      pinned={model.pinned}
      pinnedLabel={
        model.pinned
          ? modelLabel(model.pinned, { models, providerConfig })
          : undefined
      }
      defaultLabel={modelLabel(model.default, { models, providerConfig })}
      defaultProvider={model.default.provider}
      catalog={catalog}
      hosted={hosted}
      custom={model.current.provider === 'custom'}
      recommendedRank={metadata.recommendedRank}
      zdrPrices={metadata.zdrPrices}
      changing={change.changing}
      status={change.status}
      onSelect={onSelect}
      onOpenBotSettings={openBotSettings}
    />
  );
}

// A dismissal while a change is out closes the sheet; the change carries on
// and its outcome arrives as a toast.
function BotModelSheetFrame({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  return (
    <ActionSheet
      open
      onOpenChange={(open: boolean) => {
        if (!open) onClose();
      }}
      snapPoints={[75]}
      snapPointsMode="percent"
      enableContentPanningGesture={false}
      dialogScrollEnabled={false}
      dialogContentProps={{
        height: height * 0.75,
        maxWidth: SETTINGS_LIST_COLUMN_WIDTH,
      }}
      closeButton
      title="Model"
      // On narrow web the sheet is drawn inside the composer otherwise, and
      // sized against it.
      modal
    >
      <ActionSheet.SimpleHeader
        title="Model"
        subtitle="For this conversation"
      />
      {children}
    </ActionSheet>
  );
}

type BotModelListProps = {
  pinned: api.StewardModelChoice | null;
  pinnedLabel?: string;
  defaultLabel: string;
  defaultProvider: string;
  catalog: BotModelCatalog;
  hosted: boolean;
  custom: boolean;
  recommendedRank: ReadonlyMap<string, number>;
  zdrPrices: ReadonlyMap<string, number>;
  changing: string | null;
  status: string | null;
  onSelect: (choice: api.StewardModelChoice | null, rowKey: string) => void;
  onOpenBotSettings: () => void;
};

function BotModelList({
  pinned,
  pinnedLabel,
  defaultLabel,
  defaultProvider,
  catalog,
  hosted,
  custom,
  recommendedRank,
  zdrPrices,
  changing,
  status,
  onSelect,
  onOpenBotSettings,
}: BotModelListProps) {
  const [search, setSearch] = useState('');
  const [expandedProviders, setExpandedProviders] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const onExpand = useCallback((provider: string) => {
    setExpandedProviders((current) => new Set(current).add(provider));
  }, []);
  const sections = useMemo(
    () =>
      buildBotModelSheetSections({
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
        botSettings: {
          onPress: onOpenBotSettings,
          external: Platform.OS === 'web',
        },
      }),
    [
      catalog,
      changing,
      custom,
      defaultLabel,
      defaultProvider,
      expandedProviders,
      hosted,
      onExpand,
      onOpenBotSettings,
      onSelect,
      pinned,
      pinnedLabel,
      recommendedRank,
      search,
      status,
      zdrPrices,
    ]
  );

  return (
    <>
      {catalog.kind === 'offer' && catalog.providers.length > 0 ? (
        <XStack paddingHorizontal="$xl" paddingTop="$l">
          <SearchBar
            // A bar drawn again after a failure shows the search still applied.
            initialValue={search}
            placeholder="Search models"
            onChangeQuery={setSearch}
            debounceTime={0}
            inputProps={SEARCH_INPUT_PROPS}
          />
        </XStack>
      ) : null}
      <SettingsList
        surface="sheet"
        sections={sections}
        maxWidth={SETTINGS_LIST_COLUMN_WIDTH}
      />
    </>
  );
}

/** The sheet as drawn, from what it is given. */
export function BotModelSheetView({
  onClose,
  ...list
}: BotModelListProps & { onClose: () => void }) {
  return (
    <BotModelSheetFrame onClose={onClose}>
      <BotModelList {...list} />
    </BotModelSheetFrame>
  );
}
