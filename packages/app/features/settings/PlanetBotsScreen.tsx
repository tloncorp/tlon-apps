import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as api from '@tloncorp/api';
import * as store from '@tloncorp/shared/store';
import { ConfirmDialog, useIsWindowNarrow, useToast } from '@tloncorp/ui';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import type { RootStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
import { botRouteLabel } from '../../ui/components/Channel/ContextLens/botRoute';
import {
  type SettingsSectionModel,
  SettingsListScreenView,
} from '../../ui/components/SettingsList';
import { PlanetConnections } from './bot/PlanetConnections';
import { PlanetBotEditor } from './bot/PlanetBotEditor';
import { PlanetBotTaskEditor } from './bot/PlanetBotTaskEditor';
import {
  PlanetBotWorkspaceEditor,
  type WorkspaceDraft,
  workspaceSections,
} from './bot/PlanetBotWorkspaces';
import { planetBotHeading, planetBotLabel } from './bot/planetBotHeading';
import {
  type BotPage,
  type EntryDraft,
  botSections,
  memoryAndFiles,
  pageTitles,
  permissions,
  rosterSections,
  scheduledTasks,
  sharedContext,
} from './bot/planetBotSections';
import { chatTitle } from './bot/planetBotSources';

const BotBucketPreview = lazy(() =>
  import('./bot/BotBucketPreview').then(({ BotBucketPreview }) => ({
    default: BotBucketPreview,
  }))
);
type Props = NativeStackScreenProps<RootStackParamList, 'PlanetBots'>;
type Navigation = Pick<
  Props['navigation'],
  'navigate' | 'goBack' | 'isFocused'
>;

type Confirmation = {
  title: string;
  description: string;
  confirmText: string;
  edit: store.BotSettingsChange;
};

export function PlanetBotsScreen({ navigation }: Props) {
  return <PlanetBotSettingsScreen navigation={navigation} />;
}

// Key the full screen, including unsaved drafts and confirmations, to the
// selected identity. The desktop drawer reuses one route across bots.
export function PlanetBotSettingsScreen({
  navigation,
  botShip,
}: {
  navigation: Navigation;
  botShip?: string;
}) {
  const owner = useCurrentUserId();
  // This drawer is kept mounted even while another contact is open.
  // Discard drafts, confirmations and the private projection on blur.
  if (!useIsFocused()) return null;
  return (
    <PlanetBotSettings
      key={`${owner}/${botShip ?? ''}`}
      owner={owner}
      botShip={botShip}
      navigation={navigation}
    />
  );
}

function PlanetBotSettings({
  navigation,
  botShip,
  owner,
}: {
  navigation: Navigation;
  botShip?: string;
  owner: string;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const { query, save, busy } = store.useVirtualBots(owner, true);
  const { data } = query;
  const bot = data?.bots.find((entry) => entry.id === botShip);
  const contact = store.useContact({ id: botShip ?? '', enabled: !!bot });
  const { resetToDm, resetToChannel } = useRootNavigation();
  const [workspaceDraft, setWorkspaceDraft] = useState<WorkspaceDraft | null>(
    null
  );
  const closeWorkspace = useCallback(() => setWorkspaceDraft(null), []);
  const openChat = useCallback(
    (id: string, group: string) => {
      resetToChannel(id, { groupId: group });
    },
    [resetToChannel]
  );
  const [page, setPage] = useState<BotPage>('home');
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState('');
  const [draft, setDraft] = useState<
    | EntryDraft
    | { kind: 'task'; task?: api.VirtualBotTask; pick?: boolean }
    | null
  >(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const select = useCallback(
    (id: string) => {
      navigation.navigate('BotSettings', { botShip: id });
    },
    [navigation]
  );
  const back = () => {
    if (busy) return;
    if (page !== 'home') {
      setSearch('');
      setPreview('');
      setPage('home');
    } else {
      navigation.goBack();
    }
  };
  const message = useCallback(() => {
    if (botShip) void resetToDm(botShip);
  }, [botShip, resetToDm]);
  const update = useBotUpdate(
    navigation,
    data,
    save,
    setDraft,
    resetToDm,
    closeWorkspace,
    openChat
  );

  if (!data || (botShip && !bot)) {
    const unavailable = !api.supportsVirtualBots() || (data && !bot);
    return (
      <SettingsListScreenView
        title={botShip ? 'Bot settings' : pageTitles.home}
        onBackPressed={back}
        showsBackOnWideWindows
        maxWidth={600}
        loading={!unavailable && query.isPending}
        sections={[
          {
            key: 'status',
            rows: [
              {
                key: 'error',
                title: unavailable
                  ? 'This bot is unavailable on this planet.'
                  : 'Couldn’t load bot settings.',
              },
              ...(!unavailable
                ? [
                    {
                      key: 'retry',
                      title: 'Try again',
                      action: true,
                      onPress: () => void query.refetch(),
                    },
                  ]
                : []),
              ...(botShip
                ? [
                    {
                      key: 'bots',
                      title: 'My bots',
                      onPress: () => navigation.navigate('PlanetBots'),
                    },
                  ]
                : []),
            ],
          },
        ]}
      />
    );
  }
  const title =
    page === 'home'
      ? bot
        ? planetBotLabel(bot, data.bots)
        : pageTitles.home
      : page === 'global'
        ? pageTitles.global
        : planetBotHeading(
            isWindowNarrow && page === 'permissions'
              ? 'Tools'
              : pageTitles[page],
            bot,
            data.bots
          );
  const coordinator = bot?.coordination
    ? { ...bot, coordination: bot.coordination }
    : null;
  if (page === 'connections' && data.services) {
    return (
      <PlanetConnections
        data={data}
        bot={bot}
        busy={busy}
        update={update}
        back={back}
      />
    );
  }

  if (page === 'activity' && bot?.runInspector) {
    return (
      <PlanetRuns
        bot={bot}
        data={data}
        owner={owner}
        back={back}
        navigation={navigation}
      />
    );
  }

  if (workspaceDraft && coordinator) {
    return (
      <PlanetBotWorkspaceEditor
        data={data}
        bot={coordinator}
        draft={workspaceDraft}
        busy={busy}
        close={closeWorkspace}
        openChat={openChat}
        update={update}
      />
    );
  }
  if (draft?.kind === 'task') {
    if (!bot) return null;
    return (
      <PlanetBotTaskEditor
        owner={owner}
        bot={bot}
        botLabel={planetBotLabel(bot, data.bots)}
        task={draft.task}
        pick={draft.pick}
        sources={data.sources}
        busy={busy}
        close={() => setDraft(null)}
        save={update}
      />
    );
  }
  if (draft) {
    return (
      <PlanetBotEditor
        draft={draft}
        data={data}
        bot={bot}
        busy={busy}
        close={() => setDraft(null)}
        save={update}
      />
    );
  }

  let sections: SettingsSectionModel[];
  if (
    page === 'global' ||
    page === 'memory' ||
    page === 'file' ||
    page === 'skill'
  ) {
    sections = memoryAndFiles(page, data, bot, setDraft, busy, update);
  } else if (!bot) {
    sections = rosterSections(
      data,
      select,
      () => setDraft({ kind: 'create' }),
      () => setPage('global'),
      () => setPage('connections')
    );
  } else if (page === 'workspaces' && coordinator) {
    sections = workspaceSections({
      data,
      bot: coordinator,
      busy,
      update,
      search,
      edit: setWorkspaceDraft,
    });
  } else if (page === 'permissions') {
    sections = permissions(
      bot,
      busy,
      update,
      data.services ? () => setPage('connections') : undefined
    );
  } else if (page === 'sources') {
    sections = sharedContext(
      data,
      bot,
      search,
      busy || !!preview,
      update,
      setPreview
    );
  } else if (page === 'tasks') {
    sections = scheduledTasks(bot, data.sources, busy, {
      edit: (task) => setDraft({ kind: 'task', task }),
      publicTask: () => setDraft({ kind: 'task', pick: true }),
      update,
      remove: ({ id, revision, workspace }, settled) => {
        const name = {
          bot: bot.id,
          name: id,
          ...(workspace ? { workspace } : {}),
        };
        if (settled && revision) {
          setConfirmation({
            title: 'Clear task?',
            description: 'Remove this finished task from the list.',
            confirmText: 'Clear task',
            edit: { op: 'clear', ...name, revision },
          });
        } else {
          setConfirmation({
            title: 'Cancel task?',
            description: `${bot.nickname} will stop running this task.`,
            confirmText: 'Cancel task',
            edit: { op: 'cancel', ...name, revision },
          });
        }
      },
      message,
    });
  } else {
    sections = botSections(data, bot, {
      profile: () =>
        setDraft({
          kind: 'profile',
          nickname: bot.nickname,
          bio: contact.data?.bio ?? '',
          avatar: contact.data?.peerAvatarImage ?? '',
        }),
      message,
      busy,
      mainDm: () => update({ op: 'focus', bot: bot.id, name: '' }),
      systemPrompts: () =>
        navigation.navigate('BotPromptFiles', {
          botShip: bot.id,
          native: true,
        }),
      open: setPage,
      edit: setDraft,
      reset: () =>
        setConfirmation({
          title: bot.focus ? 'Reset this conversation?' : 'Reset DM context?',
          description: `${bot.nickname} will start fresh in this conversation. Pending project approvals for this conversation will expire. Other conversations, saved memories, projects, files and Messenger messages will stay.`,
          confirmText: 'Reset',
          edit: { op: 'reset', bot: bot.id },
        }),
      retire: () =>
        setConfirmation({
          title: `Delete ${bot.nickname}?`,
          description:
            'This deletes this bot’s private memory, files, projects, drafts, settings and tasks. Global memory, other bots and existing Messenger messages stay.',
          confirmText: 'Delete bot',
          edit: { retire: { ship: bot.id } },
        }),
    });
  }
  return (
    <SettingsListScreenView
      key={page}
      title={title}
      sections={sections}
      showsBackOnWideWindows={page !== 'home' || !!botShip}
      useHorizontalTitleLayout={!!botShip && !isWindowNarrow}
      onBackPressed={back}
      maxWidth={600}
      search={
        page === 'sources' || page === 'workspaces'
          ? {
              value: search,
              onChangeText: setSearch,
              placeholder:
                page === 'workspaces'
                  ? 'Find a workspace or chat'
                  : 'Find a channel or paste an item link',
              testID:
                page === 'workspaces'
                  ? 'BotWorkspaceSearch'
                  : 'BotSourceSearch',
            }
          : undefined
      }
      rightActions={[
        {
          id: 'refresh',
          icon: 'Refresh',
          label: 'Refresh bot settings',
          disabled: busy || query.isFetching,
          onPress: () => void query.refetch(),
          testID: 'RefreshPlanetBots',
        },
      ]}
      loadingSubtitle={
        busy
          ? 'Saving…'
          : preview
            ? 'Opening file…'
            : query.isError
              ? 'Refresh failed'
              : null
      }
    >
      {page === 'sources' && preview && bot && (
        <Suspense fallback={null}>
          <BotBucketPreview
            key={preview}
            bot={bot}
            source={preview}
            close={() => setPreview('')}
            send={update}
          />
        </Suspense>
      )}
      <ConfirmDialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
        title={confirmation?.title ?? ''}
        description={confirmation?.description ?? ''}
        confirmText={confirmation?.confirmText}
        destructive
        onConfirm={() => {
          if (confirmation) void update(confirmation.edit);
        }}
      />
    </SettingsListScreenView>
  );
}

// Guard the first frame before the mutation observer marks a button busy.
// A double press must never create a second moon.
function useBotUpdate(
  navigation: Navigation,
  data: api.VirtualBots | undefined,
  save: (edit: store.BotSettingsChange) => Promise<api.VirtualBots>,
  setDraft: (value: EntryDraft | null) => void,
  openDm: (id: string) => Promise<void>,
  closeWorkspace: () => void,
  openChat: (id: string, group: string) => void
) {
  const saving = useRef(false);
  // A different bot can now own the same focused desktop route.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const toast = useToast();
  return (edit: store.BotSettingsChange) => {
    if (!data || saving.current) return;
    saving.current = true;
    void save(edit)
      .then(
        (after) => {
          if (!mounted.current || !navigation.isFocused()) return;
          setDraft(null);
          closeWorkspace();
          if ('op' in edit && edit.op === 'workspace') {
            const group = `${after.owner}/${edit.key}`;
            openChat(`chat/${group}`, group);
          } else if ('retire' in edit) {
            navigation.navigate('PlanetBots');
          } else if ('mint' in edit) {
            const created = store.mintedBot(data, after, edit.mint.nickname);
            // This screen is the roster and has no selected bot. Open
            // the confirmed moon even if another contact has its name.
            if (created) void openDm(created.id);
          } else if (
            'op' in edit &&
            (edit.op === 'focus' || edit.op === 'preview')
          ) {
            void openDm(edit.bot);
          } else if ('op' in edit && edit.op === 'reset') {
            toast({
              message: 'DM context reset. Saved memories are unchanged.',
              duration: 3000,
            });
          }
        },
        (error: unknown) => {
          if (!mounted.current || !navigation.isFocused()) return;
          const pending = error instanceof store.BotUpdatePending;
          if (pending) {
            setDraft(null);
            closeWorkspace();
          }
          toast({
            message: pending
              ? 'Still waiting for the update. Refresh before trying again.'
              : error instanceof store.BotMemoryConflict
                ? 'Memory changed. Reopen this entry to review the latest version.'
                : 'Couldn’t verify the change. Refresh to check your settings.',
            duration: 5000,
          });
        }
      )
      .finally(() => {
        saving.current = false;
      });
  };
}

function PlanetRuns({
  data,
  owner,
  bot,
  back,
  navigation,
}: {
  data: api.VirtualBots;
  owner: string;
  bot: api.VirtualBot;
  back: () => void;
  navigation: Navigation;
}) {
  const focused = useIsFocused();
  const isWindowNarrow = useIsWindowNarrow();
  const history = store.usePlanetActivity(owner, focused ? bot.id : '');
  const rows = history.data ?? [];
  const title = history.isError
    ? 'Couldn’t load activity'
    : history.isLoading
      ? 'Loading runs…'
      : !rows.length
        ? 'No recent runs'
        : 'Latest conversations';
  return (
    <SettingsListScreenView
      title={planetBotHeading(pageTitles.activity, bot, data.bots)}
      useHorizontalTitleLayout={!isWindowNarrow}
      showsBackOnWideWindows
      onBackPressed={back}
      maxWidth={600}
      sections={[
        {
          key: 'runs',
          title,
          rows: rows.map((run) => {
            const origin =
              run.conversation === bot.id
                ? 'DM'
                : chatTitle(data.sources, run.conversation);
            const time = new Date(run.createdAt).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            });
            return {
              key: run.lensId,
              title: run.preview || 'View run',
              subtitle: [
                origin,
                botRouteLabel(run.botRoute, true),
                run.scheduled ? 'Scheduled task' : '',
                run.threadId ? 'Thread' : '',
                run.ownerListen ? 'Owner listening' : '',
                time,
              ]
                .filter(Boolean)
                .join(' · '),
              value: run.status === 'completed' ? 'View' : run.status,
              testID: `PlanetRun:${run.lensId}`,
              onPress: () =>
                navigation.navigate('ContextLensRun', {
                  botShip: bot.id,
                  lensId: run.lensId,
                }),
            };
          }),
          footer:
            'Open a run to inspect its model, context, tools and delivery. Only you can see these details.',
        },
        {
          key: 'refresh',
          rows: [
            {
              key: 'reload',
              title: history.isError ? 'Try again' : 'Refresh',
              action: true,
              disabled: history.isFetching,
              onPress: () => void history.refetch(),
              testID: 'RefreshPlanetActivity',
            },
          ],
        },
      ]}
    />
  );
}
