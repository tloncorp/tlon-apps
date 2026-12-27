import * as store from '@tloncorp/shared/store';
import { Pressable, Text, UrbitSigil, useIsWindowNarrow } from '@tloncorp/ui';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isWeb, useTheme } from 'tamagui';

import { useShipSwitcher } from '../../../contexts/shipSwitcher';
import { useBotCommandList } from '../../../features/botCommands/useBotCommandLists';
import { useBotModelTrigger } from '../../../features/botModels/useBotModelTrigger';
import BareChatInput from '../BareChatInput';
import { DmContextGauge } from '../MessageInput/ContextGauge';
import { DraftInputContext } from './shared';

export function ChatInput({
  draftInputContext,
}: {
  draftInputContext: DraftInputContext;
}) {
  const {
    channel,
    clearDraft,
    draftInputRef,
    editingPost,
    getDraft,
    group,
    sendPostFromDraft,
    setEditingPost,
    setShouldBlur,
    shouldBlur,
    storeDraft,
  } = draftInputContext;

  const isWindowNarrow = useIsWindowNarrow();
  const showWayfindingTooltip = store.useShowChatInputWayfinding(channel.id);
  const showBotMentionTooltip = store.useShowBotMentionWayfinding(channel.id);
  const publishedCommands = useBotCommandList(channel);
  const slashCommandManifest = store.useBotSlashCommandManifest(
    channel,
    group,
    publishedCommands
  );
  const botModel = useBotModelTrigger(channel);
  const switcher = useShipSwitcher();
  const sender = switcher?.multiple ? switcher.ship : undefined;

  return (
    // ConversationComposerPlacement owns the native bottom safe-area inset.
    <SafeAreaView
      edges={isWeb ? ['right', 'left', 'bottom'] : ['right', 'left']}
    >
      <BareChatInput
        ref={draftInputRef}
        placeholder={sender ? `Message as ${sender}` : undefined}
        shouldBlur={shouldBlur}
        setShouldBlur={setShouldBlur}
        sendPostFromDraft={sendPostFromDraft}
        groupId={channel.groupId}
        channelId={channel.id}
        groupMembers={group?.members ?? []}
        groupRoles={group?.roles ?? []}
        storeDraft={storeDraft}
        clearDraft={clearDraft}
        getDraft={getDraft}
        editingPost={editingPost}
        setEditingPost={setEditingPost}
        channelType={channel.type}
        shouldAutoFocus={!!editingPost || (isWeb && !isWindowNarrow)}
        showInlineAttachments
        showAttachmentButton
        showWayfindingTooltip={showWayfindingTooltip}
        showBotMentionTooltip={showBotMentionTooltip}
        slashCommandManifest={slashCommandManifest}
        beforeSend={
          sender && switcher ? (
            <SenderButton ship={sender} open={switcher.open} />
          ) : isWeb && !isWindowNarrow && channel.type === 'dm' ? (
            <DmContextGauge key={channel.id} channelId={channel.id} />
          ) : null
        }
        modelTrigger={botModel.trigger}
      />
      {botModel.sheet}
    </SafeAreaView>
  );
}

// Keep the sending identity visible after the placeholder disappears.
function SenderButton({ ship, open }: { ship: string; open: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Sending as ${ship}. Switch ships`}
      onPress={open}
      width={36}
      height={48}
      alignItems="center"
      justifyContent="center"
      pressStyle={{ opacity: 0.5 }}
    >
      {ship.length <= 14 ? (
        <UrbitSigil
          contactId={ship}
          renderDetail
          size={22}
          colors={{
            foregroundColor: theme.secondaryText.val,
            backgroundColor: theme.secondaryBackground.val,
          }}
        />
      ) : (
        <Text size="$label/s" color="$secondaryText">
          {ship.slice(-3)}
        </Text>
      )}
    </Pressable>
  );
}
