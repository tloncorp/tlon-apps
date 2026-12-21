import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import {
  BlockquoteInlineData,
  GroupMentionInlineData,
  InlineData,
  InlineFromType,
  LinkInlineData,
  MentionInlineData,
  StyleInlineData,
  TaskInlineData,
  TextInlineData,
} from '@tloncorp/shared/logic';
import { useGroupPreview } from '@tloncorp/shared/store';
import { RawText, Text } from '@tloncorp/ui';
import React, {
  PropsWithChildren,
  useCallback,
  useContext,
  useMemo,
} from 'react';
import { Linking, Platform } from 'react-native';
import { ColorTokens, styled } from 'tamagui';

import { useNavigation } from '../../contexts/navigation';
import { ALL_MENTION_ID } from '../BareChatInput/useMentions';
import { useContactName } from '../ContactNameV2';
import { useContentContext } from './contentUtils';

export const CodeText = styled(Text, {
  name: 'CodeText',
  size: '$mono/m',
  color: '$primaryText',
  backgroundColor: '$secondaryBackground',
  padding: '$xs',
  borderRadius: '$s',
});

export const StrikethroughText = styled(RawText, {
  name: 'StrikethroughText',
  textDecorationLine: 'line-through',
});

export const BoldText = styled(RawText, {
  name: 'BoldText',
  fontWeight: 'bold',
});

export const ItalicText = styled(RawText, {
  name: 'ItalicText',
  fontStyle: 'italic',
});

export const HighlightedText = styled(RawText, {
  name: 'HighlightedText',
  backgroundColor: '$positiveBackground',
  color: '$positiveActionText',
});

export const MentionText = styled(Text, {
  name: 'MentionText',
  color: '$positiveActionText',
  backgroundColor: '$positiveBackground',
  cursor: 'pointer',
});

export function InlineMention({
  inline,
}: PropsWithChildren<{
  inline: MentionInlineData;
}>) {
  const contactName = useContactName(inline.contactId);
  const { onGoToUserProfile } = useNavigation();
  const handlePress = useCallback(() => {
    onGoToUserProfile?.(inline.contactId);
  }, [onGoToUserProfile, inline.contactId]);
  return (
    <MentionText
      testID={`PostMention-${inline.contactId}`}
      onPress={handlePress}
      color={'$positiveActionText'}
    >
      {contactName}
    </MentionText>
  );
}

export function InlineGroupMention({
  inline,
}: PropsWithChildren<{
  inline: GroupMentionInlineData;
}>) {
  const { groupId } = useContentContext();
  const { data: group } = useGroupPreview(groupId ?? '');
  const { onGoToGroupSettings } = useNavigation();
  const handlePress = useCallback(() => {
    onGoToGroupSettings?.();
  }, [onGoToGroupSettings]);
  // All mentions serialize as `{ sect: null }` and render back as group "all",
  // while newly selected composer mentions use ALL_MENTION_ID.
  const isAllMention =
    inline.group === ALL_MENTION_ID || inline.group === 'all';
  const testIdGroup = isAllMention ? ALL_MENTION_ID : inline.group;

  const prettyRole = useMemo(() => {
    const roles = group?.roles ?? [];
    return isAllMention
      ? 'all'
      : roles.find((role) => role.id === inline.group)?.title || inline.group;
  }, [group, inline.group, isAllMention]);

  return (
    <MentionText
      testID={`PostMention-${testIdGroup}`}
      onPress={handlePress}
      color={'$positiveActionText'}
    >
      @{prettyRole}
    </MentionText>
  );
}

export function InlineLineBreak() {
  return '\n';
}

export function InlineStyle({
  inline,
  ...props
}: {
  inline: StyleInlineData;
  color?: ColorTokens;
}) {
  const StyleComponent = {
    bold: BoldText,
    italic: ItalicText,
    strikethrough: StrikethroughText,
    code: CodeText,
  }[inline.style];

  return (
    <StyleComponent {...props}>
      {inline.children.map((child, i) => (
        <InlineRenderer inline={child} key={i} />
      ))}
    </StyleComponent>
  );
}

function highlightSearchTerm(
  text: string,
  searchQuery: string
): React.ReactNode {
  if (!searchQuery || searchQuery.trim() === '') {
    return text;
  }

  // A phrase can straddle a style or mention. When this span lacks
  // the full phrase, highlight the words touching its boundaries.
  const lowerText = text.toLowerCase();
  const lowerQuery = searchQuery.toLowerCase();
  if (lowerQuery.includes(' ') && !lowerText.includes(lowerQuery)) {
    const words = lowerQuery.split(/\s+/);
    const first = words[0];
    const last = words[words.length - 1];
    if (first && lowerText.trimEnd().endsWith(first)) {
      const end = text.trimEnd().length;
      return (
        <>
          {text.slice(0, end - first.length)}
          <HighlightedText>
            {text.slice(end - first.length, end)}
          </HighlightedText>
          {text.slice(end)}
        </>
      );
    }
    if (last && lowerText.trimStart().startsWith(last)) {
      const start = text.length - text.trimStart().length;
      return (
        <>
          {text.slice(0, start)}
          <HighlightedText>
            {text.slice(start, start + last.length)}
          </HighlightedText>
          {text.slice(start + last.length)}
        </>
      );
    }
    return text;
  }

  const parts = text.split(
    new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')
  );

  return parts.map((part, index) => {
    if (part.toLowerCase() === lowerQuery) {
      return <HighlightedText key={index}>{part}</HighlightedText>;
    }
    return part;
  });
}

export function InlineText({
  inline,
  color,
}: {
  inline: TextInlineData;
  color?: ColorTokens;
}) {
  const { searchQuery } = useContentContext();

  if (searchQuery) {
    const highlightedText = highlightSearchTerm(inline.text, searchQuery);
    return color ? (
      <RawText color={color}>{highlightedText}</RawText>
    ) : (
      highlightedText
    );
  }

  return color ? <RawText color={color}>{inline.text}</RawText> : inline.text;
}

export function InlineLink({ inline: node }: { inline: LinkInlineData }) {
  const handlePress = useCallback(() => {
    trackEvent(AnalyticsEvent.ExternalLinkOpened);
    if (Platform.OS === 'web') {
      window.open(node.href, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(node.href);
    }
  }, [node.href]);

  return (
    <Text cursor="pointer" textDecorationLine="underline" onPress={handlePress}>
      {node.text || node.href}
    </Text>
  );
}

export function InlineTask({ inline: node }: { inline: TaskInlineData }) {
  return (
    <Text>
      {node.checked ? '☑' : '☐'}{' '}
      {node.children.map((child, i) => (
        <InlineRenderer inline={child} key={i} />
      ))}
    </Text>
  );
}

export function InlineBlockquote({ inline }: { inline: BlockquoteInlineData }) {
  return (
    <Text color="$tertiaryText">
      {' > '}
      {inline.children.map((child, i) => (
        <InlineRenderer inline={child} key={i} />
      ))}{' '}
    </Text>
  );
}

export type InlineRenderer<T extends InlineData> = React.ComponentType<{
  inline: T;
  color?: ColorTokens;
}>;

export type InlineRendererConfig = {
  [K in InlineData['type']]: InlineRenderer<InlineFromType<K>>;
};

export const defaultInlineRenderers: InlineRendererConfig = {
  text: InlineText,
  style: InlineStyle,
  mention: InlineMention,
  groupMention: InlineGroupMention,
  lineBreak: InlineLineBreak,
  link: InlineLink,
  task: InlineTask,
  blockquote: InlineBlockquote,
};

const InlineRendererContext = React.createContext<
  Partial<InlineRendererConfig> | undefined
>(undefined);

export const InlineRendererProvider = React.memo(
  InlineRendererContext.Provider
);

export function InlineRenderer({
  inline,
  ...props
}: {
  inline: InlineData | null;
  color?: ColorTokens;
}) {
  const renderers = useContext(InlineRendererContext);
  if (inline === null) {
    return null;
  }
  const Component = (renderers?.[inline.type] ??
    defaultInlineRenderers[inline.type]) as InlineRenderer<typeof inline>;
  return <Component inline={inline} {...props} />;
}
