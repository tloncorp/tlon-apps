import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as api from '@tloncorp/api';
import { convertContent, markdownToStory } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import {
  Button,
  ConfirmDialog,
  LoadingSpinner,
  Text,
  useToast,
} from '@tloncorp/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, YStack } from 'tamagui';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { RootStackParamList } from '../../navigation/types';
import { ScreenHeader, SettingsContentScrollView } from '../../ui';
import {
  BotSystemPromptEditorSheet,
  useBotSystemPrompts,
  useDeskSupportsPrompts,
  useRefreshStewardPrompts,
  useStewardPromptSave,
  useStewardPromptsFeed,
} from '../../ui/components/BotSystemPrompts';
import { BotPromptHeader } from '../../ui/components/BotPromptHeader';
import { ExpandableContent } from '../../ui/components/ExpandableContent';
import { NotebookContentRenderer } from '../../ui/components/NotebookPost/NotebookPost';
import {
  useSettingsListColors,
  useSettingsListHeaderColor,
  useSettingsListSurfaces,
} from '../../ui/components/SettingsList';
import {
  joinPromptFile,
  PROMPT_LABELS,
  promptDescription,
  promptDisplayText,
  promptFileAccess,
  promptLabel,
  splitPromptFile,
} from '../../ui/components/botPromptFiles';
import { BotSettingsSection } from './bot/BotSettingsUI';
import { planetBotHeading, planetBotLabel } from './bot/planetBotHeading';

type Props = NativeStackScreenProps<RootStackParamList, 'BotPromptFile'>;

// About ten lines of body text: enough to see what Tlon's default covers.
const COLLAPSED_DEFAULT_HEIGHT = 240;

/** Markdown as the notebook renders it, or the raw text if it won't parse. */
function PromptText({ text, testID }: { text: string; testID?: string }) {
  const content = useMemo(() => {
    try {
      return convertContent(markdownToStory(text), null);
    } catch {
      return null;
    }
  }, [text]);
  return (
    <YStack paddingHorizontal="$l" paddingVertical="$m" testID={testID}>
      {content ? (
        <NotebookContentRenderer content={content} marginHorizontal="$-l" />
      ) : (
        <Text size="$body" color="$primaryText">
          {text}
        </Text>
      )}
    </YStack>
  );
}

/**
 * One prompt file from the bot's workspace. Files Tlon has to keep updating
 * are read-only; for the rest, the owner edits only what sits outside Tlon's
 * managed blocks, since the prompt sync replaces those on every restart.
 */
export function BotPromptFileScreen(props: Props) {
  const { name, native, botShip } = props.route.params;
  const focused = useIsFocused();
  if (native && !focused) return null;
  return native && botShip ? (
    <PlanetPromptFile
      key={`${botShip}/${name}`}
      navigation={props.navigation}
      botShip={botShip}
      name={name}
    />
  ) : (
    <HostedPromptFile {...props} />
  );
}

function PlanetPromptFile({
  navigation,
  botShip,
  name,
}: Pick<Props, 'navigation'> & { botShip: string; name: string }) {
  const owner = useCurrentUserId();
  const { query, save } = store.useVirtualBots(owner, true);
  const bot = query.data?.bots.find((item) => item.id === botShip);
  const { page } = useSettingsListSurfaces();
  const headerColor = useSettingsListHeaderColor();
  const [editing, setEditing] = useState<{
    owner: string;
    text: string;
  } | null>(null);

  const savePrompt = useCallback(
    async (body: string) => {
      const updated = await save({ op: 'prompt', bot: botShip, name, body });
      const current = updated.bots.find((item) => item.id === botShip);
      if (!current || (current.prompts[name] ?? '') !== body) {
        throw new Error('Prompt update was not confirmed');
      }
    },
    [save, botShip, name]
  );

  const text = bot?.prompts[name] ?? '';
  const available = bot && Object.hasOwn(PROMPT_LABELS, name);
  return (
    <View flex={1} backgroundColor={page}>
      <ScreenHeader
        backgroundColor={headerColor}
        borderBottom
        backAction={navigation.goBack}
        title={planetBotHeading(promptLabel(name), bot, query.data?.bots)}
        placement="navigation"
      />
      <SettingsContentScrollView
        paddingHorizontal="$l"
        paddingTop="$l"
        safeAreaBottomOffset={24}
      >
        <YStack gap="$2xl" paddingBottom="$2xl">
          {available ? (
            <>
              <BotPromptHeader
                paddingHorizontal="$s"
                meta={name}
                description={promptDescription(name).replaceAll(
                  'Sato',
                  () => bot.nickname
                )}
              />
              <BotSettingsSection>
                {text ? (
                  <PromptText text={text} testID="BotPromptFileContents" />
                ) : (
                  <Text padding="$l" color="$secondaryText" size="$body">
                    This file is empty.
                  </Text>
                )}
              </BotSettingsSection>
              <Button
                preset="primary"
                label="Edit prompt"
                centered
                onPress={() => setEditing({ owner, text })}
                testID="BotPromptFileEdit"
              />
            </>
          ) : query.isPending && api.supportsVirtualBots() ? (
            <LoadingSpinner />
          ) : (
            <Text color="$secondaryText" size="$body">
              This prompt file is unavailable.
            </Text>
          )}
        </YStack>
      </SettingsContentScrollView>
      {available && editing?.owner === owner ? (
        <BotSystemPromptEditorSheet
          botShip={botShip}
          prompt={{ name, text }}
          planet={{
            nickname: planetBotLabel(bot, query.data?.bots ?? []),
            save: savePrompt,
          }}
          changedElsewhere={editing.text !== text}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </View>
  );
}

function HostedPromptFile(props: Props) {
  const { navigation } = props;
  const { name } = props.route.params;
  const { page: settingsPage } = useSettingsListSurfaces();
  const { row: fadeColor } = useSettingsListColors();
  const headerColor = useSettingsListHeaderColor();
  const showToast = useToast();
  const currentUserId = useCurrentUserId();
  const { botId: ownBotId } = store.useOwnBot(currentUserId);
  const botShip =
    props.route.params.botShip ??
    ownBotId ??
    api.getBotUserIdForUser(currentUserId);
  useStewardPromptsFeed(botShip);
  const promptsQuery = useBotSystemPrompts(botShip);
  const deskSupportsPrompts = useDeskSupportsPrompts();
  const refreshPrompts = useRefreshStewardPrompts();
  const savePrompt = useStewardPromptSave(botShip, name);
  const warningSeen = db.botPromptEditWarningSeen.useValue();

  // Both name the file they were opened for: the desktop settings drawer
  // keeps this screen mounted when another file is opened, and nothing begun
  // on one file may carry over to the next. Editing also holds the additions
  // it started from, so the sheet can say when the file changed underneath
  // it; the sheet itself reads the live file.
  const [editing, setEditing] = useState<{
    bot: string;
    name: string;
    baseAdditions: string;
  } | null>(null);
  const [dialog, setDialog] = useState<{
    kind: 'warning' | 'reset';
    bot: string;
    name: string;
  } | null>(null);
  const [resetting, setResetting] = useState(false);
  const isThisFile = (target: { bot: string; name: string } | null) =>
    target?.bot === botShip && target.name === name;

  const prompt =
    deskSupportsPrompts === false
      ? undefined
      : promptsQuery.data?.find((file) => file.name === name);
  const access = prompt ? promptFileAccess(prompt.name, prompt.text) : null;
  const additions = access?.kind === 'additions' ? access.additions : null;

  // The native confirmation runs the callback it was opened with, while the
  // file, and even which file this screen shows, can change while it is up:
  // reset from the file as it is when confirmed, and only the file it was
  // opened for.
  const latestRef = useRef({ bot: botShip, prompt });
  useEffect(() => {
    latestRef.current = { bot: botShip, prompt };
  });

  const handleBack = useCallback(() => navigation.goBack(), [navigation]);

  const beginEditing = useCallback(() => {
    if (additions === null) {
      return;
    }
    setEditing({ bot: botShip, name, baseAdditions: additions });
  }, [additions, botShip, name]);

  const handleEditPressed = useCallback(() => {
    if (warningSeen) {
      beginEditing();
    } else {
      setDialog({ kind: 'warning', bot: botShip, name });
    }
  }, [beginEditing, botShip, name, warningSeen]);

  const handleWarningConfirmed = useCallback(() => {
    void db.botPromptEditWarningSeen.setValue(true);
    beginEditing();
  }, [beginEditing]);

  const handleReset = useCallback(async () => {
    const { bot: currentBot, prompt: current } = latestRef.current;
    // A file that lost Tlon's blocks while the confirmation was up would
    // reset to nothing at all.
    if (
      !current ||
      currentBot !== botShip ||
      current.name !== name ||
      resetting ||
      promptFileAccess(current.name, current.text).kind !== 'additions'
    ) {
      return;
    }
    setResetting(true);
    try {
      await savePrompt(joinPromptFile(current.text, ''));
      refreshPrompts();
      showToast({ message: 'Reset to default.', duration: 3000 });
    } catch {
      showToast({ message: 'Failed to reset prompt.', duration: 3000 });
    }
    setResetting(false);
  }, [botShip, name, refreshPrompts, resetting, savePrompt, showToast]);

  const handleDialogOpenChange = useCallback((open: boolean) => {
    if (!open) {
      setDialog(null);
    }
  }, []);

  const label = promptLabel(name);
  const managedText = prompt
    ? promptDisplayText(splitPromptFile(prompt.text).managedBlocks.join('\n'))
    : '';

  let body;
  if (!prompt) {
    body =
      promptsQuery.isPending && deskSupportsPrompts !== false ? (
        <View paddingVertical="$2xl" alignItems="center">
          <LoadingSpinner />
        </View>
      ) : (
        <Text size="$label/m" color="$secondaryText" paddingHorizontal="$s">
          {"This prompt file isn't available."}
        </Text>
      );
  } else if (access?.kind === 'additions') {
    // Tlon's default leads, cut short so the owner's part stays in reach.
    // Additions get a section once there are some; until then the button is
    // the way in.
    body = (
      <>
        <BotSettingsSection
          title="Sato's default"
          subtitle="Sato keeps this part up to date."
        >
          <ExpandableContent
            // Keyed to the file: the desktop drawer reuses this screen, and
            // one file's expanded default must not open the next one's.
            key={`${botShip}/${name}`}
            collapsedHeight={COLLAPSED_DEFAULT_HEIGHT}
            fadeColor={fadeColor}
            testID="BotPromptFileDefaultExpander"
          >
            <PromptText text={managedText} testID="BotPromptFileDefault" />
          </ExpandableContent>
        </BotSettingsSection>
        <YStack gap="$xl">
          {additions ? (
            <BotSettingsSection
              title="Additions"
              subtitle="Kept when Sato updates the defaults."
            >
              <PromptText text={additions} testID="BotPromptFileAdditions" />
            </BotSettingsSection>
          ) : null}
          <YStack gap="$m">
            <Button
              preset="primary"
              label={additions ? 'Edit additions' : 'Add instructions'}
              centered
              disabled={resetting}
              onPress={handleEditPressed}
              testID="BotPromptFileEdit"
            />
            {additions ? (
              <Button
                preset="destructive"
                label="Reset to default"
                centered
                disabled={resetting}
                loading={resetting}
                onPress={() => setDialog({ kind: 'reset', bot: botShip, name })}
                testID="BotPromptFileReset"
              />
            ) : null}
          </YStack>
        </YStack>
      </>
    );
  } else {
    body = (
      <BotSettingsSection>
        <PromptText
          text={promptDisplayText(prompt.text)}
          testID="BotPromptFileContents"
        />
      </BotSettingsSection>
    );
  }

  // A file the owner can't add to says who keeps it, with what it is for.
  const note =
    access?.kind === 'unmanaged'
      ? "This file is missing Sato's defaults, so you can't edit it here. They come back the next time Sato restarts."
      : access?.kind === 'read-only'
        ? access.keptBy === 'bot'
          ? 'Read-only. Sato keeps this file up to date as it learns.'
          : 'Read-only. Sato keeps this file up to date so it keeps working.'
        : null;
  const description = promptDescription(name);

  return (
    <View flex={1} backgroundColor={settingsPage}>
      <ScreenHeader
        backgroundColor={headerColor}
        borderBottom
        backAction={handleBack}
        title={label}
        placement="navigation"
      />
      <SettingsContentScrollView
        paddingHorizontal="$l"
        paddingTop="$l"
        safeAreaBottomOffset={24}
      >
        <YStack gap="$3xl" paddingBottom="$2xl">
          <BotPromptHeader
            paddingHorizontal="$s"
            meta={name}
            description={note ? `${description} ${note}` : description}
          />
          {body}
        </YStack>
      </SettingsContentScrollView>
      {editing &&
      isThisFile(editing) &&
      prompt &&
      access?.kind === 'additions' ? (
        <BotSystemPromptEditorSheet
          key={`${botShip}/${prompt.name}`}
          botShip={botShip}
          prompt={prompt}
          changedElsewhere={editing.baseAdditions !== access.additions}
          onClose={() => setEditing(null)}
          onSaved={refreshPrompts}
        />
      ) : null}
      <ConfirmDialog
        open={dialog?.kind === 'warning' && isThisFile(dialog)}
        onOpenChange={handleDialogOpenChange}
        title={`Edit ${label}?`}
        description="What you add changes how Sato behaves in every conversation. Sato's defaults stay, and you can reset at any time."
        confirmText="Continue"
        onConfirm={handleWarningConfirmed}
      />
      <ConfirmDialog
        open={dialog?.kind === 'reset' && isThisFile(dialog)}
        onOpenChange={handleDialogOpenChange}
        destructive
        title="Reset to default?"
        description="This removes all additions, including any Sato made. Sato's defaults stay."
        confirmText="Reset"
        onConfirm={handleReset}
      />
    </View>
  );
}
