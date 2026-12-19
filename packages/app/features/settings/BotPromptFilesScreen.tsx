import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as api from '@tloncorp/api';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo } from 'react';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { RootStackParamList } from '../../navigation/types';
import {
  type BotSystemPrompt,
  useBotSystemPrompts,
  useDeskSupportsPrompts,
  useStewardPromptsFeed,
} from '../../ui/components/BotSystemPrompts';
import {
  type SettingsRowModel,
  type SettingsSectionModel,
  SettingsListScreenView,
} from '../../ui/components/SettingsList';
import {
  PROMPT_LABELS,
  promptDescription,
  promptFileAccess,
  promptFileKeeper,
  promptLabel,
  sortPromptFiles,
} from '../../ui/components/botPromptFiles';
import { planetBotHeading } from './bot/planetBotHeading';

type Props = NativeStackScreenProps<RootStackParamList, 'BotPromptFiles'>;

const NO_PROMPTS: BotSystemPrompt[] = [];

const messageRow = (title: string): SettingsRowModel => ({
  key: 'message',
  title,
  disabled: true,
  accessory: 'none',
});

/**
 * The bot's advanced settings: the prompt files its workspace runs on, read
 * from the projection mirrored into our own ship's %steward. Bot settings
 * opens it for the user's hosted bot; a bot's profile opens it for that bot.
 */
export function BotPromptFilesScreen(props: Props) {
  const params = props.route.params;
  return params?.native && params.botShip ? (
    <PlanetPromptFiles navigation={props.navigation} botShip={params.botShip} />
  ) : (
    <HostedPromptFiles {...props} />
  );
}

function PlanetPromptFiles({
  botShip,
  navigation,
}: Pick<Props, 'navigation'> & { botShip: string }) {
  const { query } = store.useVirtualBots(useCurrentUserId(), useIsFocused());
  const bot = query.data?.bots.find((item) => item.id === botShip);
  const rows: SettingsRowModel[] = bot
    ? sortPromptFiles(Object.keys(PROMPT_LABELS).map((name) => ({ name }))).map(
        ({ name }) => ({
          key: name,
          title: promptLabel(name),
          subtitle: name,
          value: bot.prompts[name] ? undefined : 'Empty',
          onPress: () =>
            navigation.navigate('BotPromptFile', {
              name,
              botShip,
              native: true,
            }),
          testID: `BotPromptFileRow:${name}`,
        })
      )
    : [
        messageRow('Prompt files are unavailable.'),
        {
          key: 'retry',
          title: 'Try again',
          action: true,
          onPress: () => void query.refetch(),
        },
      ];
  return (
    <SettingsListScreenView
      title={planetBotHeading('System Prompts', bot, query.data?.bots)}
      sections={[
        {
          key: 'prompts',
          rows,
          footer: bot
            ? `Changes apply only to ${bot.nickname}. Tool permissions and access to shared sources are managed separately.`
            : undefined,
        },
      ]}
      loading={query.isPending && api.supportsVirtualBots()}
      onBackPressed={navigation.goBack}
      showsBackOnWideWindows
      maxWidth={600}
    />
  );
}

function HostedPromptFiles(props: Props) {
  const { navigation } = props;
  const currentUserId = useCurrentUserId();
  const { botId: ownBotId } = store.useOwnBot(currentUserId);
  const botShip =
    props.route.params?.botShip ??
    ownBotId ??
    api.getBotUserIdForUser(currentUserId);
  useStewardPromptsFeed(botShip);
  const promptsQuery = useBotSystemPrompts(botShip);
  const deskSupportsPrompts = useDeskSupportsPrompts();

  const handleBack = useCallback(() => navigation.goBack(), [navigation]);

  const unsupported =
    deskSupportsPrompts === false ||
    promptsQuery.error instanceof api.PromptsUnsupportedError ||
    promptsQuery.error instanceof api.DeskUnsupportedError;
  const prompts = unsupported ? NO_PROMPTS : promptsQuery.data;
  const refetch = promptsQuery.refetch;

  const sections = useMemo<SettingsSectionModel[]>(() => {
    if (!prompts) {
      return [
        {
          key: 'prompt-files',
          title: 'Prompt files',
          rows: [
            messageRow("Couldn't load Sato's prompt files."),
            {
              key: 'retry',
              title: 'Try again',
              action: true,
              onPress: () => void refetch(),
            },
          ],
        },
      ];
    }
    if (prompts.length === 0) {
      return [
        {
          key: 'prompt-files',
          title: 'Prompt files',
          rows: [
            messageRow(
              unsupported
                ? "Prompt files aren't available yet."
                : "Sato hasn't shared its prompt files yet."
            ),
          ],
        },
      ];
    }
    const botKept = prompts.some(
      (prompt) => promptFileKeeper(prompt.name) === 'bot'
    );
    return [
      {
        key: 'prompt-files',
        title: 'Prompt files',
        footer: botKept
          ? 'Sato keeps these files up to date so it keeps working. Sato keeps its own memory. You can add to some of them.'
          : 'Sato keeps these files up to date so it keeps working. You can add to some of them.',
        rows: sortPromptFiles(prompts).map((prompt) => {
          const access = promptFileAccess(prompt.name, prompt.text);
          return {
            key: prompt.name,
            title: promptLabel(prompt.name),
            subtitle: promptDescription(prompt.name),
            value:
              access.kind === 'additions'
                ? access.additions
                  ? 'Customized'
                  : undefined
                : 'Read-only',
            onPress: () =>
              navigation.navigate('BotPromptFile', {
                name: prompt.name,
                botShip,
              }),
            testID: `BotPromptFileRow:${prompt.name}`,
          };
        }),
      },
    ];
  }, [botShip, navigation, prompts, refetch, unsupported]);

  return (
    <SettingsListScreenView
      title="Advanced"
      sections={sections}
      onBackPressed={handleBack}
      // Wide windows open this beside a profile, not under a settings list.
      showsBackOnWideWindows
      maxWidth={600}
      loading={!unsupported && promptsQuery.isPending}
    />
  );
}
