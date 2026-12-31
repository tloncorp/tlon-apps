import { findChatInputLinks } from '@tloncorp/api/client/content-helpers';
import { NavigationContext } from '@react-navigation/native';
import {
  type BareChannelPath,
  channelToContentReference,
  findBareChannelPaths,
  getCurrentUserId,
  isReferenceBoundary,
  replaceBareChannelPath,
  toContentReference,
  uneditableCitesMessage,
} from '@tloncorp/api';
import { Story, pathToCite } from '@tloncorp/api/urbit';
import {
  Attachment,
  JSONToInlines,
  REF_REGEX,
  createDevLogger,
  diaryMixedToJSON,
  extractContentTypesFromPost,
  useDebouncedValue,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import type * as domain from '@tloncorp/shared/domain';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import {
  HEADER_HEIGHT,
  LoadingSpinner,
  RawText,
  Text,
  useGlobalSearch,
  useToast,
} from '@tloncorp/ui';
import {
  type ForwardedRef,
  type RefObject,
  ReactElement,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  type TextInputInstance,
  type TextInputSelectionChangeEvent,
  type TextLayoutEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  View,
  YStack,
  getFontSize,
  getTokenValue,
  getVariableValue,
  isWeb,
  useTheme,
  useWindowDimensions,
} from 'tamagui';

import { useAttachmentContext } from '../../contexts/attachment';
import { canAddAttachment } from '../../contexts/attachmentRules';
import { useConversationComposerHeight } from '../../contexts/scroll';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { prepareWebAttachments } from '../../utils/prepareWebAttachments';
import { MentionController } from '../MentionPopup';
import { AttachmentPreviewList } from '../MessageInput/AttachmentPreviewList';
import {
  DEFAULT_MESSAGE_INPUT_HEIGHT,
  MessageInputContainer,
  MessageInputProps,
} from '../MessageInput/MessageInputBase';
import { ComposerModelTrigger } from '../MessageInput/ComposerModelTrigger';
import { hydrateEditPost } from '../MessageInput/helpers';
import { type SlashCommandController } from '../SlashCommandPopup';
import type { DraftInputHandle } from '../draftInputs/shared';
import { AnimatedInputHeight } from './AnimatedInputHeight';
import { PasteableTextInput } from './PasteableTextInput';
import { contentToTextAndMentions, textAndMentionsToContent } from './helpers';
import { PastedFile, attachPastedImageFiles } from './pastedImage';
import { type ChatDraft, toChatDraft } from './draft';
import {
  MentionOption,
  createMentionRoleOptions,
  firstDifference,
  shiftMentions,
  useMentions,
} from './useMentions';
import {
  type SlashCommandArgumentCandidate,
  type SlashCommandOption,
  type SlashCommandSelection,
  getActiveCommandLength,
  useSlashCommands,
} from './useSlashCommands';

const bareChatInputLogger = createDevLogger('bareChatInput', false);
const MESSAGE_INPUT_CONTAINER_HEIGHT = 48;
const MAX_NATIVE_INPUT_LINES = 5;

const AUTOCORRECT_FLUSH_TIMEOUT_MS = 20;
// How long a coordinated send waits for the list to show its message before
// ending the send transition anyway.
const SENT_MESSAGE_WAIT_MS = 1000;
// How long a coordinated Android send whose message has landed waits for the
// cleared composer to shrink before ending anyway.
const COMPOSER_SHRINK_WAIT_MS = 300;

function normalizePreviewUrl(url: string) {
  try {
    const parsedUrl = new URL(url);
    parsedUrl.hash = '';
    return parsedUrl.toString();
  } catch {
    return url;
  }
}

function useMaxInputHeight(maxInputHeightBasic: number) {
  const keyboardHeight = useKeyboardHeight();
  return keyboardHeight > 0
    ? maxInputHeightBasic - keyboardHeight
    : maxInputHeightBasic;
}

function previewUrls(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  // Strip backtick code spans/blocks (including unclosed ones) before
  // scanning for URLs so that URLs inside code fences are not turned into
  // link attachments. Triple-backtick alternation is listed first so that
  // ``` is not accidentally consumed by the single-backtick branch.
  const textOutsideCodeBlocks = text.replace(
    /```[\s\S]*?(?:```|$)|`[^`]*(?:`|$)/g,
    ''
  );
  let previewText = textOutsideCodeBlocks;
  if (previewText.includes('](')) {
    for (const { start, end } of findChatInputLinks(previewText).reverse()) {
      previewText = previewText.slice(0, start) + ' ' + previewText.slice(end);
    }
  }
  const matches = previewText.match(urlRegex) || [];

  // Normalize URLs (remove hash) and deduplicate
  return [...new Set(matches.map(normalizePreviewUrl))];
}

function usePasteHandler(inputRef: RefObject<TextInputInstance | null>) {
  const navigation = useContext(NavigationContext);
  const { attachAssets, canUpload, runAttachmentTask } = useAttachmentContext();
  useEffect(() => {
    if (!isWeb || !canUpload) return;

    const handlePaste = (event: ClipboardEvent) => {
      // Stacked routes keep their composers mounted. Only the active route
      // may accept a background paste, and other editors own their own paste.
      if (navigation && !navigation.isFocused()) return;
      const target = event.target;
      if (
        target &&
        target instanceof HTMLElement &&
        target !== (inputRef.current as unknown as HTMLElement) &&
        target.closest(
          'input, textarea, [contenteditable="true"], [role="dialog"], dialog'
        )
      )
        return;

      const files = Array.from(event.clipboardData?.items ?? [])
        .filter((item) => /^(image|video)\//.test(item.type))
        .map((item) => item.getAsFile())
        .filter((file): file is File => file != null);
      if (!files.length) return;

      return runAttachmentTask(async () => {
        attachAssets(await prepareWebAttachments(files));
      });
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [attachAssets, canUpload, inputRef, navigation, runAttachmentTask]);
}

interface Decoration {
  start: number;
  end: number;
  kind: 'mention' | 'command';
  display: string;
  id: string;
}

// Transparent, but not zero: React Native on Android reads a text colour of
// zero as unset and draws the text in the default colour.
const UNSEEN_TEXT_COLOR = 'rgba(255,255,255,0)';

interface TextWithDecorationsProps {
  text: string;
  mentions: Array<{ start: number; end: number; display: string; id: string }>;
  commandLength?: number | null;
  textColor: string;
  // Lay the tokens out without drawing them, for an overlay that only places
  // what follows the text.
  unseen?: boolean;
}

// Renders the input text with mentions and an optional leading command token
// highlighted. The command span (when present) always starts at index 0 and a
// mention can never overlap it — mentions begin at or after the first
// whitespace, and the command token contains none — so a single sorted walk
// over both span kinds is unambiguous.
function TextWithDecorations({
  text,
  mentions,
  commandLength,
  textColor,
  unseen,
}: TextWithDecorationsProps) {
  const decorations: Decoration[] = mentions.map((mention) => ({
    start: mention.start,
    end: mention.end,
    kind: 'mention',
    display: mention.display,
    id: mention.id,
  }));

  if (commandLength != null && commandLength > 0) {
    decorations.push({
      start: 0,
      end: commandLength,
      kind: 'command',
      display: text.slice(0, commandLength),
      id: 'command',
    });
  }

  if (!text || decorations.length === 0) {
    return <RawText color={textColor}>{text}</RawText>;
  }

  const sorted = [...decorations].sort((a, b) => a.start - b.start);
  const textParts: ReactElement[] = [];

  if (sorted[0].start > 0) {
    textParts.push(
      <RawText key="text-start" color={textColor}>
        {text.slice(0, sorted[0].start)}
      </RawText>
    );
  }

  sorted.forEach((decoration, index) => {
    if (unseen) {
      textParts.push(
        <RawText key={`unseen-${index}`} color={UNSEEN_TEXT_COLOR}>
          {decoration.display}
        </RawText>
      );
    } else if (decoration.kind === 'command') {
      textParts.push(
        <Text
          key={`command-${index}`}
          testID="SlashCommandToken"
          color="$primaryText"
          backgroundColor="$secondaryBackground"
        >
          {decoration.display}
        </Text>
      );
    } else {
      textParts.push(
        <Text
          key={`mention-${decoration.id}-${index}`}
          testID={`SelectedMention-${decoration.id}`}
          color="$positiveActionText"
          backgroundColor="$positiveBackground"
        >
          {decoration.display}
        </Text>
      );
    }

    const nextStart = sorted[index + 1]?.start ?? text.length;
    if (decoration.end < nextStart) {
      textParts.push(
        <RawText key={`text-${index}`} color={textColor}>
          {text.slice(decoration.end, nextStart)}
        </RawText>
      );
    }
  });

  return <>{textParts}</>;
}

function LinkPreviewLoading() {
  return (
    <View
      backgroundColor="$secondaryBackground"
      padding="$m"
      margin="$m"
      borderRadius="$m"
      alignItems="center"
      justifyContent="center"
      width={240}
      height={200}
      overflow="hidden"
    >
      <LoadingSpinner color="$primaryText" size="small" />
    </View>
  );
}

function BareChatInput(
  {
    shouldBlur,
    setShouldBlur,
    channelId,
    groupId,
    groupRoles,
    storeDraft,
    clearDraft,
    getDraft,
    editingPost,
    setEditingPost,
    showAttachmentButton,
    paddingHorizontal,
    initialHeight = DEFAULT_MESSAGE_INPUT_HEIGHT,
    backgroundColor,
    placeholder = 'Message',
    image,
    showInlineAttachments,
    channelType,
    onSend,
    goBack,
    shouldAutoFocus,
    showWayfindingTooltip,
    showBotMentionTooltip,
    slashCommandManifest,
    completeSlashCommandArguments,
    slashCommandValuesSource,
    beforeSend,
    sendPostFromDraft,
    modelTrigger,
  }: MessageInputProps,
  ref: ForwardedRef<DraftInputHandle>
) {
  const { bottom, top } = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const maxInputHeightBasic = useMemo(
    () => height - HEADER_HEIGHT - bottom - top,
    [height, bottom, top]
  );
  const {
    attachments,
    addAttachment,
    clearAttachments,
    resetAttachments,
    removeAttachment,
    preparingAttachments,
    runAttachmentTask,
  } = useAttachmentContext();
  const [controlledText, setControlledText] = useState('');
  // Async reference conversion must apply to the latest text, not the text
  // its callback closed over.
  const controlledTextRef = useRef(controlledText);
  controlledTextRef.current = controlledText;
  // Native caret position, so a conversion can leave it where the user was.
  const nativeSelectionRef = useRef<number | null>(null);
  const showToast = useToast();
  const [initialReferencePaths] = useState(() =>
    attachments.flatMap((attachment) =>
      attachment.type === 'reference' ? [attachment.path] : []
    )
  );
  const textEditVersion = useRef(0);
  const [pendingComposerSends, setPendingComposerSends] = useState(0);
  const pendingComposerSendsRef = useRef(0);
  const awaitingComposerSettlement = useRef(false);
  const {
    beginSend: beginComposerSend,
    finishSend: finishComposerSend,
    isSendCoordinated,
    registerSentMessageShown,
  } = useConversationComposerHeight();
  // While the list coordinates a send it keeps its rows where they are, so the
  // composer can shrink at once as it is cleared. The rows then rise once,
  // when the message lands, by the message less the space the composer gave
  // back, instead of rising for the message and dropping as the composer
  // shrinks after it.
  const [composerSnapsOnSend, setComposerSnapsOnSend] = useState(false);
  // Android sends at once, so its message can land before the cleared
  // composer lays out and shrinks. That send ends once the composer has
  // shrunk: the list keeps holding its rows until then (see `PostList`).
  const composerShrinkPending = useRef(false);
  const composerShrinkWait = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  useEffect(() => () => clearTimeout(composerShrinkWait.current), []);
  const handleComposerHeightSettled = useCallback(() => {
    composerShrinkPending.current = false;
    clearTimeout(composerShrinkWait.current);
    if (
      awaitingComposerSettlement.current &&
      pendingComposerSendsRef.current === 0
    ) {
      awaitingComposerSettlement.current = false;
      setComposerSnapsOnSend(false);
      finishComposerSend();
    }
  }, [finishComposerSend]);
  // Ends a coordinated send once the list shows its message.
  const releaseCoordinatedSend = useRef<(() => void) | null>(null);
  useEffect(
    () => registerSentMessageShown(() => releaseCoordinatedSend.current?.()),
    [registerSentMessageShown]
  );
  const [inputHeight, setInputHeight] = useState(initialHeight);
  const [modelCaptionHeight, setModelCaptionHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const shownModelTrigger = editingPost ? undefined : modelTrigger;
  const handleContentLayout = useCallback(
    (event: LayoutChangeEvent) =>
      setContentHeight(event.nativeEvent.layout.height),
    []
  );
  const [sendError, setSendError] = useState(false);
  const [initializedDraft, setInitializedDraft] = useState<{
    getDraft: MessageInputProps['getDraft'];
    editingPostId: string | undefined;
  } | null>(null);
  const hasSetInitialContent =
    initializedDraft?.getDraft === getDraft &&
    initializedDraft.editingPostId === editingPost?.id;
  const markInitialContentReady = useCallback(() => {
    setInitializedDraft({ getDraft, editingPostId: editingPost?.id });
  }, [getDraft, editingPost?.id]);
  const pendingDraftClears = useRef(0);
  const draftReadGeneration = useRef(0);
  const clearComposerDraft = useCallback(() => {
    draftReadGeneration.current += 1;
    pendingDraftClears.current += 1;
    return clearDraft().finally(() => {
      pendingDraftClears.current -= 1;
      // Sending/cancelling already clears the composer. Re-reading here can
      // restore the old draft before storage finishes clearing it.
      setInitializedDraft({ getDraft, editingPostId: undefined });
    });
  }, [clearDraft, getDraft]);
  const hasAutoFocused = useRef(false);
  const lastAutoFocusedChannelId = useRef<string | undefined>(channelId);
  const lastAutoFocusedEditId = useRef<string | undefined>(undefined);
  const [needsHeightAdjustmentAfterLoad, setNeedsHeightAdjustmentAfterLoad] =
    useState(false);

  const roleOptions = useMemo(() => {
    return createMentionRoleOptions(groupRoles);
  }, [groupRoles]);

  const {
    mentions,
    validOptions,
    mentionSearchText,
    mentionCaret,
    waitingForMentionCandidates,
    isMentionModeActive,
    hasMentionCandidates,
    setMentions,
    handleMention,
    handleSelectMention,
    handleMentionEscape,
    handleMentionSoftDismiss,
    resetMentionMode,
    shiftActiveMention,
  } = useMentions({ chatId: groupId ?? channelId, groupId, roleOptions });
  const {
    isSlashCommandModeActive,
    slashCommandQuery,
    rankedSlashCommands,
    argumentCompletion,
    argumentCommand,
    argumentHint,
    hasSlashCommandCandidates,
    isSlashCommandPopupVisible,
    isTypedInFull,
    handleSlashCommandInput,
    handleSelectSlashCommand,
    handleSelectSlashCommandArgument,
    handleSlashCommandEscape,
    resetSlashCommandMode,
  } = useSlashCommands({
    manifest: slashCommandManifest,
    completeArguments: completeSlashCommandArguments,
    valuesSource: slashCommandValuesSource,
  });
  const maxInputHeight = useMaxInputHeight(maxInputHeightBasic);
  const inputLineHeight = Math.ceil(getFontSize('$m') * 1.2);
  const inputPadding = getTokenValue('$l', 'space');
  const [lineMeasurement, setLineMeasurement] = useState<{
    fontScale: number;
    height: number;
  }>();
  const scaledLineHeight =
    lineMeasurement?.fontScale === fontScale
      ? lineMeasurement.height
      : inputLineHeight * fontScale;
  const measureLineHeight = useCallback(
    ({ nativeEvent: { lines } }: TextLayoutEvent) => {
      if (lines.length < 2) return;
      const height = lines[1].y - lines[0].y;
      if (height <= 0) return;
      setLineMeasurement((previous) =>
        previous?.fontScale === fontScale && previous.height === height
          ? previous
          : { fontScale, height }
      );
    },
    [fontScale]
  );
  // Android's material input pill is 48dp tall and bottom-anchors its content
  // so multiline composers grow upward. Fill that pill at the single-line
  // height; otherwise the 44dp text input sits 4dp low inside it.
  const minimumInputHeight = Math.max(
    Platform.OS === 'android'
      ? Math.max(initialHeight, MESSAGE_INPUT_CONTAINER_HEIGHT)
      : initialHeight,
    isWeb ? 0 : scaledLineHeight + inputPadding * 2
  );
  // Cap the native text viewport, leaving attachment previews their own space.
  // Extra text scrolls inside the input instead of consuming the conversation.
  const maximumTextInputHeight = isWeb
    ? maxInputHeight - getTokenValue('$s', 'space')
    : Math.max(
        minimumInputHeight,
        Math.min(
          maxInputHeight - getTokenValue('$s', 'space'),
          MAX_NATIVE_INPUT_LINES * scaledLineHeight + inputPadding * 2
        )
      );
  // The hint's layer wraps as the input does, but the text and the hint
  // together may need a line more. Held to the input's lines, a hint that
  // does not fit is cut on the last of them.
  const [hintLayerHeight, setHintLayerHeight] = useState(0);
  const handleHintLayerLayout = useCallback(
    (event: LayoutChangeEvent) =>
      setHintLayerHeight(event.nativeEvent.layout.height),
    []
  );
  const hintLayerLines =
    hintLayerHeight <= minimumInputHeight + 1
      ? 1
      : Math.round((hintLayerHeight - inputPadding * 2) / scaledLineHeight);
  const inputRef = useRef<TextInputInstance>(null);
  const runSendMessageRef = useRef<((isEdit: boolean) => void) | null>(null);
  const pendingAutocorrectSendRef = useRef<{ isEdit: boolean } | null>(null);
  const [queuedSend, setQueuedSend] = useState<{ isEdit: boolean } | null>(
    null
  );

  usePasteHandler(inputRef);

  const [linkMetaLoading, setLinkMetaLoading] = useState(false);
  // Track current input session to cancel stale link previews
  const inputSessionRef = useRef(0);
  const disableSend =
    preparingAttachments ||
    (controlledText.trim() === '' && attachments.length === 0);

  // Debounced text for URL watching - syncs link attachments with URLs in text
  const debouncedText = useDebouncedValue(controlledText, 500);
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const referenceEdits = useRef({
    paths: initialReferencePaths,
    version: 0,
    removals: new Map<string, number>(),
  });
  useLayoutEffect(() => {
    const current = referenceEdits.current;
    const paths = attachments.flatMap((attachment) =>
      attachment.type === 'reference' ? [attachment.path] : []
    );
    for (const path of current.paths) {
      if (!paths.includes(path)) {
        current.removals.set(path, ++current.version);
      }
    }
    current.paths = paths;
  }, [attachments]);
  const prevUrlsRef = useRef<string[]>([]);
  // Strips post, group and app references out of the text and attaches them.
  // Channel paths are left in place: they need a lookup before they convert.
  const processReferences = useCallback(
    (text: string): string => {
      const spans: { start: number; end: number }[] = [];
      for (const match of text.matchAll(new RegExp(REF_REGEX.source, 'g'))) {
        const ref = match[0];
        if (!isReferenceBoundary(text, match.index)) {
          continue;
        }
        const cite = pathToCite(ref);
        if (!cite) {
          continue;
        }
        const reference = toContentReference(cite);
        if (!reference || reference.referenceType === 'channelLink') {
          continue;
        }

        addAttachment({
          type: 'reference',
          reference,
          path: ref,
        });

        spans.push({ start: match.index, end: match.index + ref.length });
      }

      // Removed by position, last first, so a copy of the same path inside a
      // URL earlier on is left alone.
      return spans.reduceRight(
        (newText, { start, end }) =>
          newText.slice(0, start) + newText.slice(end),
        text
      );
    },
    [addAttachment]
  );

  // On native the children re-render replaces the buffer after a reference
  // pass, so a clear would wipe the remaining text (seen on an iOS simulator).
  // It's cleared only when nothing is left, as the children render nothing.
  // No setNativeProps({ text }): iOS prepends it to the children's text.
  const syncNativeText = useCallback((text: string, cursor?: number) => {
    if (isWeb) {
      return;
    }
    // .clear() uses mostRecentEventCount, which isn't updated until after
    // onChangeText returns; a synchronous call would be rejected as stale.
    if (text === '') {
      setTimeout(() => {
        inputRef.current?.clear();
      }, 0);
    } else {
      requestAnimationFrame(() => {
        const at = cursor ?? text.length;
        inputRef.current?.setSelection(at, at);
      });
    }
  }, []);

  // A channel path becomes a card only for a channel we know. The lookup is
  // async, so the result applies only if the path is still in the text, and
  // to the text and mentions as they are by then. Later paths go first so an
  // earlier removal can't shift their spans.
  const knownChannelsRef = useRef(new Map<string, boolean>());
  const convertChannelPaths = useCallback(
    async (channelPaths: BareChannelPath[]) => {
      const known = await Promise.all(
        channelPaths.map(async ({ channelId }) => {
          const cached = knownChannelsRef.current.get(channelId);
          if (cached != null) {
            return cached;
          }
          const isKnown = !!(await db.getChannel({ id: channelId }));
          knownChannelsRef.current.set(channelId, isKnown);
          return isKnown;
        })
      );
      for (let i = channelPaths.length - 1; i >= 0; i--) {
        if (!known[i]) {
          continue;
        }
        const channelPath = channelPaths[i];
        const [path, reference] = channelToContentReference(
          channelPath.channelId
        );
        const attachment: Attachment = { type: 'reference', reference, path };
        const currentText = controlledTextRef.current;
        const nextText = replaceBareChannelPath(currentText, channelPath);
        if (
          nextText === null ||
          !canAddAttachment(attachmentsRef.current, attachment).ok
        ) {
          continue;
        }
        if (!addAttachment(attachment)) {
          continue;
        }
        controlledTextRef.current = nextText;
        setControlledText(nextText);
        const editPosition = firstDifference(currentText, nextText);
        const delta = nextText.length - currentText.length;
        setMentions((current) =>
          shiftMentions(current, editPosition, delta, nextText)
        );
        shiftActiveMention(editPosition, delta);
        const cursor = nativeSelectionRef.current;
        const nextCursor =
          cursor == null
            ? nextText.length
            : Math.min(
                nextText.length,
                cursor >= editPosition - delta
                  ? cursor + delta
                  : Math.min(cursor, editPosition)
              );
        nativeSelectionRef.current = nextCursor;
        syncNativeText(nextText, nextCursor);
      }
    },
    [addAttachment, setMentions, shiftActiveMention, syncNativeText]
  );

  const lastProcessedRef = useRef('');
  const mentionRef = useRef<MentionController>(null);
  const slashCommandRef = useRef<SlashCommandController>(null);

  const getWebSelectionStart = useCallback(() => {
    if (!isWeb) {
      return undefined;
    }
    // Web inputs expose selectionStart, which the native instance type omits.
    const selectionStart = (
      inputRef.current as
        | (TextInputInstance & { selectionStart?: number })
        | null
    )?.selectionStart;
    return typeof selectionStart === 'number' ? selectionStart : undefined;
  }, []);

  const webHistoryEdit = useRef(false);
  const pendingMentionCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (pendingMentionCaret.current === null) return;
    const caret = pendingMentionCaret.current;
    pendingMentionCaret.current = null;
    (
      inputRef.current as unknown as HTMLTextAreaElement | null
    )?.setSelectionRange(caret, caret);
  });

  const handleSelectionChange = useCallback(
    (event: TextInputSelectionChangeEvent) => {
      const { start, end } = event.nativeEvent.selection;
      nativeSelectionRef.current = end;
      if (
        isWeb &&
        isMentionModeActive &&
        (start !== end || end !== mentionCaret)
      ) {
        handleMentionSoftDismiss();
      }
    },
    [isMentionModeActive, mentionCaret, handleMentionSoftDismiss]
  );

  const handlePasteFiles = useCallback(
    (files: PastedFile[]) => {
      void runAttachmentTask(() =>
        attachPastedImageFiles(files, addAttachment)
      );
    },
    [addAttachment, runAttachmentTask]
  );

  const handleTextChange = useCallback(
    (newText: string) => {
      textEditVersion.current += 1;
      const pendingSend = pendingAutocorrectSendRef.current;
      pendingAutocorrectSendRef.current = null;

      const oldText = controlledText;
      const historyEdit = webHistoryEdit.current;
      webHistoryEdit.current = false;

      bareChatInputLogger.log('text change', newText);

      // String#match resets the shared global regex, where .test would leave
      // its lastIndex behind for the next change.
      const hasReference = newText.match(REF_REGEX) != null;

      // Only process references if the text contains a reference and hasn't
      // been processed before. Rewriting the input's text after removing a
      // reference can fire onChangeText again with the same text; this guard
      // keeps that from looping.
      if (hasReference && lastProcessedRef.current !== newText) {
        lastProcessedRef.current = newText;
        const textWithoutRefs = processReferences(newText);
        const cursorPos = getWebSelectionStart();
        const adjustedCursorPos =
          cursorPos != null
            ? Math.max(0, cursorPos - (newText.length - textWithoutRefs.length))
            : undefined;
        controlledTextRef.current = textWithoutRefs;
        setControlledText(textWithoutRefs);
        handleMention(oldText, textWithoutRefs, adjustedCursorPos, historyEdit);
        handleSlashCommandInput(textWithoutRefs, adjustedCursorPos);
        if (textWithoutRefs !== newText) {
          syncNativeText(textWithoutRefs);
        }

        // A one-character change at the end may be a path still being typed
        // (`/gen` on the way to `/general`), so it waits for a delimiter;
        // a bulk insert such as a paste can convert at the end straight away.
        convertChannelPaths(
          findBareChannelPaths(textWithoutRefs, {
            includeLastWord: newText.length - oldText.length > 1,
          })
        ).catch((e) => {
          bareChatInputLogger.error('failed to convert channel paths', e);
        });
      } else if (!hasReference) {
        // if there's no reference to process, just update normally
        const cursorPos = getWebSelectionStart();
        controlledTextRef.current = newText;
        setControlledText(newText);
        handleMention(oldText, newText, cursorPos, historyEdit);
        handleSlashCommandInput(newText, cursorPos);
      }

      if (pendingSend) {
        setQueuedSend(pendingSend);
      }
    },
    [
      controlledText,
      processReferences,
      getWebSelectionStart,
      handleMention,
      handleSlashCommandInput,
      syncNativeText,
      convertChannelPaths,
    ]
  );

  const onMentionSelect = useCallback(
    (option: MentionOption) => {
      const selectionResult = handleSelectMention(
        option,
        controlledText,
        getWebSelectionStart()
      );

      if (!selectionResult) {
        return;
      }

      textEditVersion.current += 1;
      if (isWeb) pendingMentionCaret.current = selectionResult.cursorPosition;
      setControlledText(selectionResult.text);

      // Force focus back to input after mention selection.
      inputRef.current?.focus();

      if (!isWeb) {
        // The children own the native text. Move only the caret after they
        // render the replacement, leaving it after the trailing space.
        requestAnimationFrame(() => {
          inputRef.current?.setSelection(
            selectionResult.cursorPosition,
            selectionResult.cursorPosition
          );
        });
      }
    },
    [handleSelectMention, controlledText, getWebSelectionStart]
  );

  const applySlashCommandEdit = useCallback(
    (selection: SlashCommandSelection) => {
      textEditVersion.current += 1;
      const newText = selection.text;

      // Mentions after the replaced text move with it. The slice-validity
      // filter is a safety net against any drift.
      const updatedMentions =
        selection.delta === 0
          ? mentions
          : mentions
              .map((mention) =>
                mention.start >= selection.replacedEnd
                  ? {
                      ...mention,
                      start: mention.start + selection.delta,
                      end: mention.end + selection.delta,
                    }
                  : mention
              )
              .filter(
                (mention) =>
                  mention.start >= 0 &&
                  mention.end <= newText.length &&
                  newText.slice(mention.start, mention.end) === mention.display
              );

      setControlledText(newText);
      setMentions(updatedMentions);

      // Force focus back to input after slash command selection.
      inputRef.current?.focus();

      if (!isWeb) {
        // As with mention selection, the native input text is driven by its
        // children. Move only the selection after React has rendered the
        // replacement text so the next character lands after the command.
        requestAnimationFrame(() => {
          inputRef.current?.setSelection(
            selection.cursorPosition,
            selection.cursorPosition
          );
        });
      }
    },
    [mentions, setMentions]
  );

  const onSlashCommandSelect = useCallback(
    (option: SlashCommandOption) => {
      applySlashCommandEdit(handleSelectSlashCommand(option, controlledText));
    },
    [applySlashCommandEdit, handleSelectSlashCommand, controlledText]
  );

  const onSlashCommandArgumentSelect = useCallback(
    (candidate: SlashCommandArgumentCandidate) => {
      const selection = handleSelectSlashCommandArgument(
        candidate,
        controlledText
      );
      if (selection) {
        // Unlike a command name, an argument can sit before other text.
        if (isWeb) pendingMentionCaret.current = selection.cursorPosition;
        applySlashCommandEdit(selection);
      }
    },
    [applySlashCommandEdit, handleSelectSlashCommandArgument, controlledText]
  );

  const sendMessage = useCallback(
    async (isEdit?: boolean) => {
      // Chat rebuilds an edited post's references only from the ones stored
      // parsed, so any cite still stored raw (including one an older build
      // couldn't parse) would be dropped. Refuse before the composer clears so
      // the edited text survives.
      if (isEdit && editingPost) {
        const uneditableCites = extractContentTypesFromPost(
          editingPost
        ).blocks.flatMap((block) => ('cite' in block ? [block.cite] : []));
        if (uneditableCites.length > 0) {
          showToast({
            message: uneditableCitesMessage(uneditableCites),
            duration: 2500,
          });
          setSendError(true);
          return;
        }
      }
      const jsonContent = textAndMentionsToContent(controlledText, mentions);
      const inlines = JSONToInlines(jsonContent);

      const draft: domain.PostDataDraft = (() => {
        const draftBase = {
          channelId,
          content: inlines,
          // Unlike Gallery, Chat keeps every item from a multi-selection in
          // the same post.
          attachments,
          image: image?.uri,
          channelType,
          replyToPostId: null,
        };
        if (isEdit && editingPost?.id) {
          return {
            ...draftBase,
            isEdit,
            editTargetPostId: editingPost.id,
          };
        } else {
          return draftBase;
        }
      })();

      // Cancel any pending link preview requests
      inputSessionRef.current += 1;
      setLinkMetaLoading(false);

      // Keep the occupied composer space until the optimistic message exists,
      // so clearing a tall draft cannot pull history down before its arrival.
      let holdingComposerHeight = !isWeb && !isEdit;
      if (holdingComposerHeight) {
        beginComposerSend();
        awaitingComposerSettlement.current = true;
        pendingComposerSendsRef.current += 1;
        setPendingComposerSends((count) => count + 1);
      }
      // A coordinated send ends when the list shows the message, not on
      // enqueue, so the list keeps its rows still until the message lands.
      const coordinated = holdingComposerHeight && isSendCoordinated();
      setComposerSnapsOnSend(coordinated);
      composerShrinkPending.current = coordinated && Platform.OS !== 'ios';
      let sentMessageWait: ReturnType<typeof setTimeout> | undefined;
      const releaseComposerHeight = () => {
        if (!holdingComposerHeight) {
          return;
        }
        holdingComposerHeight = false;
        pendingComposerSendsRef.current -= 1;
        setPendingComposerSends((count) => count - 1);
        if (coordinated) {
          clearTimeout(sentMessageWait);
          if (releaseCoordinatedSend.current === releaseComposerHeight) {
            releaseCoordinatedSend.current = null;
          }
          if (composerShrinkPending.current) {
            // The composer ends the send once it has shrunk.
            composerShrinkWait.current = setTimeout(
              handleComposerHeightSettled,
              COMPOSER_SHRINK_WAIT_MS
            );
            return;
          }
          // The composer already settled when it shrank at send.
          handleComposerHeightSettled();
        }
      };
      if (coordinated) {
        releaseCoordinatedSend.current = releaseComposerHeight;
        sentMessageWait = setTimeout(
          releaseComposerHeight,
          SENT_MESSAGE_WAIT_MS
        );
      }

      const draftClear = isEdit ? undefined : clearComposerDraft();
      controlledTextRef.current = '';
      setControlledText('');
      setMentions([]);
      bareChatInputLogger.log('clearing attachments');
      clearAttachments();
      bareChatInputLogger.log('resetting input height');
      setInputHeight(initialHeight);
      setEditingPost?.(undefined);
      resetMentionMode();
      resetSlashCommandMode();

      try {
        // On iOS the list holds its rows while the composer shrinks, so let
        // the cleared composer lay out and shrink before the message is
        // added; otherwise both land in one frame, the list follows the
        // message first and drops back as the composer shrinks after it.
        // Android's list follows the composer instead, so it sends at once.
        if (coordinated && Platform.OS === 'ios') {
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve())
          );
        }
        bareChatInputLogger.log('sending message');
        const sendOperation = sendPostFromDraft(draft, {
          onEnqueued: coordinated ? undefined : releaseComposerHeight,
          scrollHandled: isSendCoordinated(),
        });
        bareChatInputLogger.log('clearing draft');
        await draftClear;
        await sendOperation;
      } catch (e) {
        bareChatInputLogger.error('Error sending message', e);
        setSendError(true);
      } finally {
        releaseComposerHeight();
        onSend?.();
        bareChatInputLogger.log('sent message');
      }
    },
    [
      sendPostFromDraft,
      attachments,
      onSend,
      mentions,
      controlledText,
      editingPost,
      clearAttachments,
      clearComposerDraft,
      setEditingPost,
      image,
      channelType,
      channelId,
      setMentions,
      initialHeight,
      resetMentionMode,
      resetSlashCommandMode,
      beginComposerSend,
      handleComposerHeightSettled,
      isSendCoordinated,
      showToast,
    ]
  );

  const runSendMessage = useCallback(
    async (isEdit: boolean) => {
      try {
        await sendMessage(isEdit);
      } catch (e) {
        bareChatInputLogger.trackError('failed to send', e);
        setSendError(true);
      } finally {
        setTimeout(() => {
          // allow some time for send errors to be displayed
          // before clearing the error state
          setSendError(false);
        }, 2000);
      }
    },
    [sendMessage]
  );

  runSendMessageRef.current = runSendMessage;

  const submit = useCallback(
    (isEdit: boolean) => {
      if (disableSend) return;
      if (Platform.OS !== 'ios') {
        runSendMessage(isEdit);
        return;
      }

      // iOS applies a pending autocorrection when the send button is tapped,
      // and delivers the corrected text through onChangeText after this handler
      // has already run.
      pendingAutocorrectSendRef.current = { isEdit };
      setTimeout(() => {
        if (pendingAutocorrectSendRef.current) {
          pendingAutocorrectSendRef.current = null;
          runSendMessageRef.current?.(isEdit);
        }
      }, AUTOCORRECT_FLUSH_TIMEOUT_MS);
    },
    [disableSend, runSendMessage]
  );

  // React batches setQueuedSend with the state updates in handleTextChange, so
  // this effect runs after the commit that carries the corrected text and the
  // mention offsets it shifted.
  useEffect(() => {
    if (!queuedSend) {
      return;
    }
    setQueuedSend(null);
    runSendMessage(queuedSend.isEdit);
  }, [queuedSend, runSendMessage]);

  const handleSend = useCallback(async () => {
    submit(false);
  }, [submit]);

  const handleEdit = useCallback(async () => {
    Keyboard.dismiss();
    if (!editingPost || disableSend) {
      return;
    }
    submit(true);
  }, [submit, editingPost, disableSend]);

  useEffect(() => {
    if (lastAutoFocusedChannelId.current !== channelId) {
      lastAutoFocusedChannelId.current = channelId;
      hasAutoFocused.current = false;
      lastAutoFocusedEditId.current = undefined;
    }
    if (!editingPost) {
      lastAutoFocusedEditId.current = undefined;
    }
    if (!shouldAutoFocus) {
      hasAutoFocused.current = false;
      lastAutoFocusedEditId.current = undefined;
      return;
    }
    if (shouldBlur) return;
    if (editingPost) {
      if (lastAutoFocusedEditId.current === editingPost.id) return;
      lastAutoFocusedEditId.current = editingPost.id;
      hasAutoFocused.current = true;
      inputRef.current?.focus();
      return;
    }
    if (hasAutoFocused.current) return;
    if (!isWeb) {
      hasAutoFocused.current = true;
      inputRef.current?.focus();
      return;
    }

    // Focus can trigger synchronous extension scans of the whole document.
    // Let the channel paint first, unless typing starts right away.
    const previous = document.activeElement;
    const cleanup = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', cancel, true);
    };
    const cancel = () => {
      hasAutoFocused.current = true;
      cleanup();
    };
    const focus = () => {
      cancel();
      const active = document.activeElement;
      if (!active || active === document.body || active === previous) {
        inputRef.current?.focus();
      }
    };
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(focus);
    });
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Shift') return;
      if (
        event.key.length === 1 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        focus();
      } else {
        cancel();
      }
    }
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', cancel, true);
    return cleanup;
  }, [channelId, shouldBlur, shouldAutoFocus, editingPost]);

  // Blur input when needed
  useEffect(() => {
    if (shouldBlur) {
      inputRef.current?.blur();
      setShouldBlur(false);
    }
  }, [shouldBlur, setShouldBlur]);

  // Sync link attachments with URLs in text
  // This effect watches for URL changes and updates link previews accordingly
  useEffect(() => {
    const currentUrls = previewUrls(debouncedText);

    const prevUrls = prevUrlsRef.current;
    const linksByUrl = new Map(
      attachmentsRef.current
        .filter((a) => a.type === 'link')
        .map((a) => [normalizePreviewUrl(a.url), a] as const)
    );

    const removedUrls = prevUrls.filter((url) => !currentUrls.includes(url));
    const addedUrls = currentUrls.filter(
      (url) => !prevUrls.includes(url) && !linksByUrl.has(url)
    );

    // Remove attachments for URLs no longer in text
    removedUrls.forEach((url) => {
      const attachment = linksByUrl.get(url);
      if (attachment) {
        bareChatInputLogger.log('removing stale link attachment', { url });
        removeAttachment(attachment);
      }
    });

    // Fetch metadata for new URLs
    if (addedUrls.length > 0) {
      setLinkMetaLoading(true);
      const currentSession = inputSessionRef.current;

      Promise.all(
        addedUrls.map((url) =>
          store.getLinkMetaWithFallback(url).then((linkMetadata) => {
            // Check if this request is still valid
            if (
              currentSession !== inputSessionRef.current ||
              !previewUrls(controlledTextRef.current).includes(url)
            ) {
              bareChatInputLogger.log('ignoring stale link metadata', {
                url,
              });
              return;
            }

            if (!linkMetadata) {
              bareChatInputLogger.error('no link metadata', { url });
              return;
            }

            bareChatInputLogger.log('link metadata', { linkMetadata });

            if (linkMetadata.type === 'page') {
              const { type, ...rest } = linkMetadata;
              addAttachment({
                type: 'link',
                resourceType: type,
                ...rest,
              });
            }

            if (linkMetadata.type === 'file') {
              if (linkMetadata.isImage) {
                addAttachment({
                  type: 'image',
                  file: {
                    uri: url,
                    height: 300,
                    width: 300,
                    mimeType: linkMetadata.mime,
                  },
                });
              } else {
                const fileType = linkMetadata.mime.split('/')[1];
                const fileName = url.split('/').pop();

                addAttachment({
                  type: 'link',
                  url: url,
                  title: fileName,
                  description: fileType,
                });
              }
            }
          })
        )
      ).finally(() => {
        if (currentSession === inputSessionRef.current) {
          setLinkMetaLoading(false);
        }
      });
    }

    prevUrlsRef.current = currentUrls;
  }, [debouncedText, addAttachment, removeAttachment]);

  const adjustInputHeightProgrammatically = useCallback(() => {
    if (!isWeb || !inputRef.current) {
      return;
    }

    const el = inputRef.current;
    const htmlEl = el as unknown as HTMLElement;
    if (
      htmlEl &&
      'style' in htmlEl &&
      'offsetHeight' in htmlEl &&
      'clientHeight' in htmlEl &&
      'scrollHeight' in htmlEl
    ) {
      // We need to use requestAnimationFrame to ensure DOM is fully updated
      // after setting the text state before calculating the scrollHeight.
      requestAnimationFrame(() => {
        htmlEl.style.height = '0'; // Temporarily shrink to calculate scrollHeight correctly
        const newHeight =
          htmlEl.offsetHeight - htmlEl.clientHeight + htmlEl.scrollHeight;
        // Only resize if new height is greater than initial height to avoid shrinking unnecessarily
        if (newHeight > initialHeight) {
          htmlEl.style.height = `${newHeight}px`;
          setInputHeight(newHeight);
        } else {
          // Ensure it resets to initial height if content is smaller
          htmlEl.style.height = `${initialHeight}px`;
          setInputHeight(initialHeight);
        }
      });
    }
  }, [initialHeight]);

  const setInputFromDraft = useCallback(
    (
      draft: ChatDraft | null,
      restoreText: boolean,
      referenceVersion: number
    ) => {
      const { text, mentions } =
        draft?.editor ?? contentToTextAndMentions(draft ?? {});
      if (restoreText) {
        setControlledText(text);
        setMentions(mentions);
      }
      // References live outside the text input, so restore them separately.
      // Keep attachments supplied by actions such as Quote or Forward.
      // Ignore references removed since this read began, while still merging
      // unrelated saved references with newly added ones.
      for (const attachment of draft?.referenceAttachments ?? []) {
        if (
          (referenceEdits.current.removals.get(attachment.path) ?? 0) <=
            referenceVersion &&
          !attachmentsRef.current.some(
            (current) =>
              current.type === 'reference' && current.path === attachment.path
          )
        ) {
          addAttachment(attachment);
        }
      }
      markInitialContentReady();
      setNeedsHeightAdjustmentAfterLoad(true);
    },
    [setMentions, addAttachment, markInitialContentReady]
  );

  const reloadDraft = useCallback(async () => {
    try {
      const version = textEditVersion.current;
      const referenceVersion = referenceEdits.current.version;
      const generation = draftReadGeneration.current;
      const draft = await getDraft();
      if (
        generation !== draftReadGeneration.current ||
        pendingDraftClears.current > 0
      )
        return;
      if (!editingPost) {
        setInputFromDraft(
          draft,
          version === textEditVersion.current,
          referenceVersion
        );
      }
      inputRef.current?.focus();
    } catch (e) {
      bareChatInputLogger.error('Error loading draft', e);
    }
  }, [editingPost, getDraft, setInputFromDraft]);

  useImperativeHandle(
    ref,
    () => ({
      exitFullscreen: () => {},
      startDraft: () => void reloadDraft(),
      focusInput: () => inputRef.current?.focus(),
    }),
    [reloadDraft]
  );

  // Set initial content from draft or post that is being edited
  useEffect(() => {
    let cancelled = false;
    if (!hasSetInitialContent && pendingDraftClears.current === 0) {
      const version = textEditVersion.current;
      const referenceVersion = referenceEdits.current.version;
      const generation = draftReadGeneration.current;
      bareChatInputLogger.log('setting initial content');
      // An edit hydrates from the post even if the ordinary draft read is slow.
      const initialDraft = editingPost ? Promise.resolve(null) : getDraft();
      initialDraft
        .then((draft) => {
          if (
            cancelled ||
            generation !== draftReadGeneration.current ||
            pendingDraftClears.current > 0
          )
            return;
          bareChatInputLogger.log('got draft', draft);
          if (!editingPost) {
            setInputFromDraft(
              draft,
              version === textEditVersion.current,
              referenceVersion
            );
          }

          if (editingPost && editingPost.content) {
            const { story, attachments, isEmpty } = hydrateEditPost(
              editingPost,
              'references-media'
            );

            if (isEmpty) {
              markInitialContentReady();
              return;
            }

            resetAttachments(attachments);
            const jsonContent = diaryMixedToJSON(
              story?.filter(
                (c) => !('type' in c) && !('block' in c && 'image' in c.block)
              ) as Story
            );

            bareChatInputLogger.log('jsonContent', jsonContent);
            const { text, mentions } = contentToTextAndMentions(jsonContent);
            bareChatInputLogger.log('setting initial content', text, mentions);
            setControlledText(text);
            setMentions(mentions);
            markInitialContentReady();
            setNeedsHeightAdjustmentAfterLoad(true);
          }

          if (editingPost?.image) {
            addAttachment({
              type: 'image',
              file: {
                uri: editingPost.image,
                height: 0,
                width: 0,
              },
            });
          }
        })
        .catch((e) => {
          // a try/catch around getDraft().then(...) can't catch async
          // rejections, so handle them here
          bareChatInputLogger.error('Error setting initial content', e);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [
    getDraft,
    hasSetInitialContent,
    editingPost,
    resetAttachments,
    addAttachment,
    setInputFromDraft,
    setMentions,
    markInitialContentReady,
  ]);

  // Persist text and reference previews together, including reference-only
  // changes. Before hydration, only save explicit local input, not the empty
  // initial render.
  useEffect(() => {
    if (editingPost || pendingDraftClears.current > 0) return;
    const referencePaths = attachments.flatMap((attachment) =>
      attachment.type === 'reference' ? [attachment.path] : []
    );
    const referencesChanged =
      referencePaths.length !== initialReferencePaths.length ||
      referencePaths.some(
        (path, index) => path !== initialReferencePaths[index]
      );
    if (
      !hasSetInitialContent &&
      (initializedDraft !== null ||
        (textEditVersion.current === 0 && !referencesChanged))
    )
      return;
    void storeDraft(toChatDraft(controlledText, mentions, attachments));
  }, [
    editingPost,
    initialReferencePaths,
    hasSetInitialContent,
    initializedDraft,
    controlledText,
    mentions,
    attachments,
    storeDraft,
  ]);

  useEffect(() => {
    if (needsHeightAdjustmentAfterLoad) {
      adjustInputHeightProgrammatically();
      setNeedsHeightAdjustmentAfterLoad(false); // Reset the flag
    }
  }, [needsHeightAdjustmentAfterLoad, adjustInputHeightProgrammatically]);

  const handleCancelEditing = useCallback(() => {
    // Cancel any pending link preview requests
    inputSessionRef.current += 1;
    setLinkMetaLoading(false);

    setEditingPost?.(undefined);
    setControlledText('');
    clearAttachments();
    setInputHeight(initialHeight);
    resetMentionMode();
    resetSlashCommandMode();
    setMentions([]);
  }, [
    setEditingPost,
    clearAttachments,
    initialHeight,
    resetMentionMode,
    resetSlashCommandMode,
    setMentions,
  ]);

  const theme = useTheme();
  const placeholderTextColor = {
    placeholderTextColor: getVariableValue(theme.secondaryText),
  };
  const inputTextColor = getVariableValue(theme.primaryText);

  // Highlighting is fully derived from text — no stored spans, no offset
  // bookkeeping. It lights up immediately on hydrated draft/edit text, even
  // though that text never re-opens the popup (intentional asymmetry).
  const commandLength = useMemo(
    () =>
      getActiveCommandLength(controlledText, slashCommandManifest?.commands),
    [controlledText, slashCommandManifest]
  );

  const adjustTextInputSize = (e: any) => {
    if (!isWeb) {
      return;
    }

    const el = e?.target;
    if (el && 'style' in el && 'height' in el.style) {
      el.style.height = 0;
      const newHeight = el.offsetHeight - el.clientHeight + el.scrollHeight;
      el.style.height = `${newHeight}px`;
      setInputHeight(newHeight);
    }
  };

  const { setIsOpen } = useGlobalSearch();

  const handleBlur = useCallback(() => {
    setShouldBlur(true);
  }, [setShouldBlur]);

  const { botId: ownBotId } = store.useOwnBot(getCurrentUserId());
  const handleFocus = useCallback(() => {
    // dismiss wayfinding tooltip if needed
    if (logic.isPersonalChatChannel(channelId)) {
      db.wayfindingProgress.setValue((prev) => ({
        ...prev,
        tappedChatInput: true,
      }));
    }
    // The user's own bot DM only, matching `useShowBotMentionWayfinding`:
    // focusing another user's Tlonbot must not dismiss a coach mark that has
    // not been seen.
    if (ownBotId !== null && channelId === ownBotId) {
      db.wayfindingProgress.setValue((prev) => ({
        ...prev,
        tappedHomeGroupHint: true,
      }));
    }
  }, [channelId, ownBotId]);

  const handleKeyPress = useCallback(
    (e: any) => {
      const keyEvent = e.nativeEvent as unknown as KeyboardEvent;
      if (!isWeb || keyEvent.isComposing || keyEvent.keyCode === 229) return;

      if (
        (keyEvent.metaKey || keyEvent.ctrlKey) &&
        keyEvent.key.toLowerCase() === 'k'
      ) {
        e.preventDefault();
        inputRef.current?.blur();
        setIsOpen(true);
        return;
      }

      if (keyEvent.key === 'ArrowUp' || keyEvent.key === 'ArrowDown') {
        if (isSlashCommandModeActive && hasSlashCommandCandidates) {
          e.preventDefault();
          slashCommandRef.current?.handleSlashCommandKey(keyEvent.key);
          return;
        }
        if (isMentionModeActive && hasMentionCandidates) {
          e.preventDefault();
          mentionRef.current?.handleMentionKey(keyEvent.key);
          return;
        }
      }

      if (
        keyEvent.key === 'Tab' &&
        !keyEvent.shiftKey &&
        isSlashCommandModeActive &&
        hasSlashCommandCandidates
      ) {
        e.preventDefault();
        slashCommandRef.current?.handleSlashCommandKey('Enter');
        return;
      }

      if (keyEvent.key === 'Escape') {
        if (isSlashCommandModeActive && isSlashCommandPopupVisible) {
          e.preventDefault();
          handleSlashCommandEscape();
          return;
        }
        if (isMentionModeActive) {
          e.preventDefault();
          handleMentionEscape();
          return;
        }
      }

      if (keyEvent.key === 'Enter' && !keyEvent.shiftKey) {
        e.preventDefault();
        // Enter on the command's own row, or on a word already typed in
        // full, sends the message; Tab accepts a word, moving on to what may
        // follow.
        const selectedArgument =
          slashCommandRef.current?.selectedArgument() ?? null;
        const sendsAsTyped =
          slashCommandRef.current?.isCommandSelected() ||
          (selectedArgument !== null && isTypedInFull(selectedArgument));
        if (
          isSlashCommandModeActive &&
          hasSlashCommandCandidates &&
          !sendsAsTyped
        ) {
          slashCommandRef.current?.handleSlashCommandKey('Enter');
        } else if (isMentionModeActive && hasMentionCandidates) {
          mentionRef.current?.handleMentionKey('Enter');
        } else if (isMentionModeActive && waitingForMentionCandidates) {
          return;
        } else if (editingPost && !disableSend) {
          handleEdit();
        } else if (!disableSend) {
          handleSend();
        }
      }
    },
    [
      isMentionModeActive,
      isSlashCommandModeActive,
      setIsOpen,
      handleMentionEscape,
      handleSlashCommandEscape,
      hasMentionCandidates,
      waitingForMentionCandidates,
      hasSlashCommandCandidates,
      isSlashCommandPopupVisible,
      isTypedInFull,
      editingPost,
      disableSend,
      handleEdit,
      handleSend,
    ]
  );

  return (
    <MessageInputContainer
      beforeSend={beforeSend}
      onPressSend={handleSend}
      setShouldBlur={setShouldBlur}
      containerHeight={MESSAGE_INPUT_CONTAINER_HEIGHT}
      disableSend={disableSend}
      sendError={sendError}
      showWayfindingTooltip={showWayfindingTooltip}
      showBotMentionTooltip={showBotMentionTooltip}
      isMentionModeActive={isMentionModeActive}
      isSlashCommandModeActive={isSlashCommandModeActive}
      mentionText={mentionSearchText}
      mentionOptions={validOptions}
      slashCommandOptions={rankedSlashCommands}
      slashCommandQuery={slashCommandQuery}
      slashCommandArgument={argumentCompletion}
      slashCommandArgumentCommand={argumentCommand}
      mentionRef={mentionRef}
      slashCommandRef={slashCommandRef}
      onSelectMention={onMentionSelect}
      onSelectSlashCommand={onSlashCommandSelect}
      onSelectSlashCommandArgument={onSlashCommandArgumentSelect}
      onDismissMentions={handleMentionSoftDismiss}
      onDismissSlashCommands={handleSlashCommandEscape}
      showAttachmentButton={showAttachmentButton}
      isEditing={!!editingPost}
      cancelEditing={handleCancelEditing}
      onPressEdit={handleEdit}
      goBack={goBack}
      contentBackgroundColor={backgroundColor}
      modelCaptionHeight={shownModelTrigger ? modelCaptionHeight : 0}
      // One line of text and the caption, with nothing above them: the
      // controls center on the input, as they sit when there is no caption.
      centerControls={
        Boolean(shownModelTrigger) &&
        contentHeight > 0 &&
        contentHeight <= minimumInputHeight + modelCaptionHeight + 1
      }
    >
      <YStack
        onLayout={shownModelTrigger ? handleContentLayout : undefined}
        flex={1}
        paddingHorizontal={paddingHorizontal}
        maxHeight={maxInputHeight}
        justifyContent="center"
      >
        {!isWeb && (
          // Android scales large text nonlinearly. Measure native line spacing
          // instead of assuming fontScale is a multiplier for the height cap.
          <RawText
            accessible={false}
            pointerEvents="none"
            position="absolute"
            opacity={0}
            fontSize={getFontSize('$m')}
            lineHeight={inputLineHeight}
            includeFontPadding={false}
            onTextLayout={measureLineHeight}
          >
            {'M\nM'}
          </RawText>
        )}
        {linkMetaLoading && <LinkPreviewLoading />}
        {showInlineAttachments && <AttachmentPreviewList />}
        <AnimatedInputHeight
          minimumHeight={minimumInputHeight}
          holdHeight={pendingComposerSends > 0 && !composerSnapsOnSend}
          snapShrink={composerSnapsOnSend}
          onHeightSettled={handleComposerHeightSettled}
        >
          <PasteableTextInput
            testID="MessageInput"
            ref={inputRef}
            value={isWeb ? controlledText : undefined}
            onChangeText={handleTextChange}
            onSelectionChange={handleSelectionChange}
            onChange={
              isWeb
                ? (event) => {
                    const { inputType } =
                      event.nativeEvent as unknown as InputEvent;
                    webHistoryEdit.current =
                      inputType === 'historyUndo' ||
                      inputType === 'historyRedo';
                    adjustTextInputSize(event);
                  }
                : undefined
            }
            onLayout={isWeb && controlledText ? adjustTextInputSize : undefined}
            onBlur={handleBlur}
            onFocus={handleFocus}
            onKeyPress={handleKeyPress}
            onPasteFiles={isWeb ? undefined : handlePasteFiles}
            multiline
            scrollEnabled={isWeb ? undefined : true}
            placeholder={placeholder}
            {...(!isWeb ? placeholderTextColor : {})}
            style={{
              backgroundColor: 'transparent',
              minHeight: minimumInputHeight,
              // Let the native input auto-size while it has content; force the
              // initial height when empty. The uncontrolled native input keeps a
              // stale (expanded) measurement after the text is cleared on send,
              // so an explicit height on empty snaps it back to a single line.
              height: isWeb
                ? inputHeight
                : controlledText === ''
                  ? minimumInputHeight
                  : undefined,
              maxHeight: maximumTextInputHeight,
              paddingHorizontal: inputPadding,
              paddingTop: inputPadding,
              paddingBottom: inputPadding,
              fontSize: getFontSize('$m'),
              // Match the decoration overlay even when emoji change font metrics.
              fontFamily: isWeb ? 'inherit' : undefined,
              lineHeight: isWeb ? getFontSize('$m') * 1.2 : inputLineHeight,
              includeFontPadding: isWeb ? undefined : false,
              verticalAlign: 'middle',
              letterSpacing: -0.032,
              color: inputTextColor,
              ...(isWeb ? placeholderTextColor : {}),
              ...(isWeb ? ({ outlineStyle: 'none' } as any) : {}),
            }}
            // Hack to prevent @p's and command tokens getting squiggled on web
            spellCheck={!mentions.length && commandLength == null}
          >
            {isWeb ? undefined : (
              <TextWithDecorations
                text={controlledText}
                mentions={mentions}
                commandLength={commandLength}
                textColor="$primaryText"
              />
            )}
          </PasteableTextInput>
          {isWeb &&
            !!controlledText &&
            (mentions.length > 0 || commandLength != null) && (
              // Drawn over the input, so the hint after the text is never
              // part of the message and never moves the caret.
              <View
                height={inputHeight}
                position="absolute"
                top={0}
                left={0}
                right={0}
                overflow="hidden"
                pointerEvents="none"
              >
                <RawText
                  paddingHorizontal="$l"
                  paddingTop="$l"
                  fontSize="$m"
                  lineHeight={getFontSize('$m') * 1.2}
                  letterSpacing={-0.032}
                  color="$primaryText"
                >
                  <TextWithDecorations
                    text={controlledText}
                    mentions={mentions}
                    commandLength={commandLength}
                    textColor="transparent"
                  />
                  {argumentHint ? (
                    <Text color="$tertiaryText" testID="SlashCommandHint">
                      {argumentHint}
                    </Text>
                  ) : null}
                </RawText>
              </View>
            )}
          {!isWeb && argumentHint ? (
            // The native input's children are its text, so the hint cannot be
            // one of them: it is drawn over the input, after an unseen copy
            // of the text, centred as the input centres its own.
            <View
              position="absolute"
              top={0}
              left={0}
              right={0}
              bottom={0}
              justifyContent="center"
              overflow="hidden"
              pointerEvents="none"
              onLayout={handleHintLayerLayout}
              testID="SlashCommandHintLayer"
            >
              <RawText
                numberOfLines={hintLayerLines}
                paddingHorizontal={inputPadding}
                fontSize={getFontSize('$m')}
                lineHeight={inputLineHeight}
                includeFontPadding={false}
                letterSpacing={-0.032}
                color={UNSEEN_TEXT_COLOR}
              >
                <TextWithDecorations
                  text={controlledText}
                  mentions={mentions}
                  commandLength={commandLength}
                  textColor={UNSEEN_TEXT_COLOR}
                  unseen
                />
                <Text color="$tertiaryText" testID="SlashCommandHint">
                  {argumentHint}
                </Text>
              </RawText>
            </View>
          ) : null}
        </AnimatedInputHeight>
        {shownModelTrigger ? (
          // Outside AnimatedInputHeight, which holds and snaps the input's
          // height around a send.
          <ComposerModelTrigger
            {...shownModelTrigger}
            onHeightChange={setModelCaptionHeight}
          />
        ) : null}
      </YStack>
    </MessageInputContainer>
  );
}

const Composer = forwardRef(BareChatInput);

export default forwardRef<DraftInputHandle, MessageInputProps>(
  function ChatComposer(props, ref) {
    const { preparingEdit } = useAttachmentContext();
    if (preparingEdit) return null;
    return (
      <Composer key={props.editingPost?.id ?? 'draft'} {...props} ref={ref} />
    );
  }
);
