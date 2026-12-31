import { useIsFocused } from '@react-navigation/native';
import * as store from '@tloncorp/shared/store';
import { useIsWindowNarrow } from '@tloncorp/ui';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isWeb } from 'tamagui';

import { useBotCommandList } from '../../../features/botCommands/useBotCommandLists';
import { useBotCommandValuesSource } from '../../../features/botCommands/useBotCommandValues';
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

  const isFocused = useIsFocused();
  const isWindowNarrow = useIsWindowNarrow();
  const showWayfindingTooltip = store.useShowChatInputWayfinding(channel.id);
  const showBotMentionTooltip = store.useShowBotMentionWayfinding(channel.id);
  const publishedCommands = useBotCommandList(channel);
  const slashCommandManifest = store.useBotSlashCommandManifest(
    channel,
    group,
    publishedCommands
  );
  const slashCommandValuesSource = useBotCommandValuesSource(channel);
  const { data: completionsDisabled } =
    store.useBotCommandCompletionsDisabled();
  const botModel = useBotModelTrigger(channel);

  return (
    // ConversationComposerPlacement owns the native bottom safe-area inset.
    <SafeAreaView
      edges={isWeb ? ['right', 'left', 'bottom'] : ['right', 'left']}
    >
      <BareChatInput
        ref={draftInputRef}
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
        shouldAutoFocus={
          isFocused && (!!editingPost || (isWeb && !isWindowNarrow))
        }
        showInlineAttachments
        showAttachmentButton
        showWayfindingTooltip={showWayfindingTooltip}
        showBotMentionTooltip={showBotMentionTooltip}
        slashCommandManifest={slashCommandManifest}
        slashCommandValuesSource={slashCommandValuesSource}
        completeSlashCommandArguments={!completionsDisabled}
        beforeSend={
          isWeb && !isWindowNarrow && channel.type === 'dm' ? (
            <DmContextGauge key={channel.id} channelId={channel.id} />
          ) : null
        }
        modelTrigger={botModel.trigger}
      />
      {botModel.sheet}
    </SafeAreaView>
  );
}
