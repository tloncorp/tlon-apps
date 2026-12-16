import * as utils from '@tloncorp/api/lib/utils';
import * as db from '@tloncorp/shared/db';
import { Icon, IconType, Text } from '@tloncorp/ui';
import { ComponentProps, ReactElement, useMemo } from 'react';
import { ColorTokens, styled, withStaticProperties } from 'tamagui';
import { View, XStack, YStack } from 'tamagui';

import { useContact } from '../contexts/appDataContext';
import { getAndroidRoundedBackgroundKey, numberWithMax } from '../utils';
import {
  ChannelAvatar,
  ContactAvatar,
  ImageAvatar,
  SystemIconAvatar,
} from './Avatar';
import ContactName from './ContactName';
import { GroupAvatar } from './GroupAvatar';

export interface BaseListItemProps<T> {
  model: T;
  StartIcon?: ReactElement | null;
  EndIcon?: ReactElement | null;
  EndContent?: ReactElement | null;
  onPress?: (model: T) => void;
  onLongPress?: (model: T) => void;
  unreadCount?: number;
  isFocused?: boolean;
  disableOptions?: boolean;
}

export type ListItemProps<T> = BaseListItemProps<T> &
  Omit<ComponentProps<typeof ListItemFrame>, keyof BaseListItemProps<T>>;

export const ListItemFrame = styled(XStack, {
  name: 'ListItemFrame',
  padding: '$l',
  borderRadius: '$xl',
  flexDirection: 'row',
  flexShrink: 1,
  gap: '$l',
  justifyContent: 'space-between',
  alignItems: 'stretch',
  backgroundColor: '$transparent',
  userSelect: 'none',
});

const ListItemIconContainer = styled(View, {
  name: 'ListItemIconContainer',
  backgroundColor: '$secondaryBackground',
  width: '$4xl',
  height: '$4xl',
  borderRadius: '$s',
  overflow: 'hidden',
  flex: 0,
  variants: {
    rounded: {
      true: {
        borderRadius: '$2xl',
      },
    },
  } as const,
});

export type ListItemIconContainerProps = ComponentProps<
  typeof ListItemIconContainer
>;

const ListItemGroupIcon = GroupAvatar;

const ListItemChannelIcon = ChannelAvatar;

const ListItemContactIcon = ContactAvatar;

const ListItemSystemIcon = SystemIconAvatar;

const ListItemImageIcon = ImageAvatar;

const ListItemMainContent = styled(YStack, {
  name: 'ListItemMainContent',
  flex: 1,
  justifyContent: 'space-around',
  height: '$4xl',
});

const ListItemTitle = styled(Text, {
  name: 'ListItemTitle',
  fontFamily: '$body',
  color: '$primaryText',
  numberOfLines: 1,
  size: '$label/l',
  paddingBottom: 1,
  variants: {
    dimmed: {
      true: {
        color: '$tertiaryText',
      },
    },
  },
});

const ListItemSubtitleWithIcon = XStack.styleable<{ icon?: IconType }>(
  (props, ref) => {
    return (
      <XStack gap="$xs" alignItems="center" {...props} ref={ref}>
        {props.icon && (
          <Icon type={props.icon} color={'$tertiaryText'} size="$s" />
        )}
        <ListItemSubtitle>{props.children}</ListItemSubtitle>
      </XStack>
    );
  },
  {
    staticConfig: {
      componentName: 'ListItemSubtitleWithIcon',
    },
  }
);

const ListItemSubtitleIcon = styled(Icon, {
  name: 'ListItemSubtitleIcon',
  color: '$tertiaryText',
  size: '$s',
});

const ListItemSubtitle = styled(Text, {
  name: 'ListItemSubtitle',
  numberOfLines: 1,
  size: '$label/m',
  color: '$tertiaryText',
});

// The chat list's row, as Ochre draws it (Content Examples, DMRows): a 17pt
// name over a preview in the secondary text colour, with the time and count
// hung from the top of the end column rather than centred in it.
const ListItemChatTitle = styled(ListItemTitle, {
  name: 'ListItemChatTitle',
  size: '$label/xl',
});

const ListItemChatMainContent = styled(ListItemMainContent, {
  name: 'ListItemChatMainContent',
  justifyContent: 'flex-start',
  paddingTop: '$s',
  // Ochre's 14 between the lines, less the title's 1pt bottom padding.
  gap: 13,
});

const ListItemChatSubtitle = styled(ListItemSubtitle, {
  name: 'ListItemChatSubtitle',
  color: '$secondaryText',
});

export const ListItemTimeText = styled(Text, {
  name: 'ListItemTimeText',
  numberOfLines: 1,
  color: '$tertiaryText',
  size: '$label/m',
  paddingBottom: '$xs',
});

const ListItemTime = ListItemTimeText.styleable<{
  time?: Date | number | null;
}>(
  ({ time, ...props }, ref) => {
    const formattedTime = useMemo(() => {
      if (!time) {
        return null;
      }
      const date = new Date(time);
      const meta = utils.makePrettyDayAndDateAndTime(date);
      if (meta.diff > 7) {
        return utils.makeShortDate(new Date(time));
      } else if (meta.diff > 0) {
        return meta.day;
      } else {
        return meta.time;
      }
    }, [time]);
    return (
      <ListItemTimeText {...props} ref={ref}>
        {formattedTime ?? ''}
      </ListItemTimeText>
    );
  },
  {
    staticConfig: {
      componentName: 'ListItemTime',
    },
  }
);

const ListItemCount = ({
  notified,
  muted,
  count,
  opacity = 1,
  ...rest
}: {
  notified: boolean;
  muted?: boolean;
  count: number;
  opacity?: number;
} & ComponentProps<typeof View>) => {
  const foregroundColor: ColorTokens = notified
    ? '$positiveActionText'
    : '$secondaryText';
  const backgroundColor: ColorTokens = notified
    ? '$positiveBackground'
    : '$secondaryBackground';
  const resolvedBackgroundColor = count < 1 ? undefined : backgroundColor;
  // A muted item shows its bell even with nothing unread. The zero stays
  // mounted, invisible and zero-width, so the row keeps its usual height.
  const bellOnly = muted && count < 1;
  return (
    <View
      key={getAndroidRoundedBackgroundKey(resolvedBackgroundColor)}
      opacity={opacity}
      paddingHorizontal={'$m'}
      backgroundColor={resolvedBackgroundColor}
      borderRadius="$l"
      {...rest}
    >
      <ListItemCountNumber
        hidden={count < 1 && !muted}
        gap={bellOnly ? 0 : '$s'}
      >
        {muted && (
          <Icon
            testID="MutedIndicator"
            type="Muted"
            customSize={[12, 12]}
            color={foregroundColor}
          />
        )}
        <Text
          testID="UnreadCountNumber"
          size="$label/m"
          color={foregroundColor}
          {...(bellOnly ? { width: 0, opacity: 0, overflow: 'hidden' } : {})}
        >
          {numberWithMax(count, 256)}
        </Text>
      </ListItemCountNumber>
    </View>
  );
};

const ListItemCountNumber = styled(XStack, {
  name: 'ListItemCountNumber',
  gap: '$s',
  alignItems: 'center',
  paddingVertical: '$s',
  variants: {
    hidden: {
      true: {
        opacity: 0,
      },
    },
  },
});

ListItemCount.displayName = 'ListItemCount';

export const ListItemPostPreview = ({
  post,
  showAuthor = true,
  chat = false,
}: {
  post: Pick<db.Post, 'authorId' | 'textContent' | 'hidden'>;
  showAuthor?: boolean;
  /** Styled for the chat list, like `ChatSubtitle`. */
  chat?: boolean;
}) => {
  const isAuthorBlocked = useContact(post.authorId)?.isBlocked;

  const getPreviewContent = () => {
    if (isAuthorBlocked) {
      return '(Post from blocked user)';
    }
    if (post.hidden) {
      return '(This post has been hidden)';
    }
    return post.textContent ?? '';
  };

  const previewContent = getPreviewContent();

  const Subtitle = chat ? ListItemChatSubtitle : ListItemSubtitle;
  return (
    <Subtitle>
      {showAuthor && !isAuthorBlocked && !post.hidden ? (
        <>
          <ContactName
            userId={post.authorId}
            showNickname
            color={chat ? '$secondaryText' : '$tertiaryText'}
            size="$label/m"
          />
          {': '}
        </>
      ) : null}
      {previewContent}
    </Subtitle>
  );
};

ListItemPostPreview.displayName = 'ListItemPostPreview';

const ListItemEndContent = styled(YStack, {
  name: 'ListItemEndContent',
  paddingTop: '$xs',
  gap: '$2xs',
  justifyContent: 'center',
  alignItems: 'flex-end',
  $gtSm: {
    paddingTop: 0,
  },
});

const ListItemChatEndContent = styled(ListItemEndContent, {
  name: 'ListItemChatEndContent',
  paddingTop: '$m',
  gap: '$m',
  justifyContent: 'flex-start',
});

const ListItemChatTime = (props: ComponentProps<typeof ListItemTime>) => (
  <ListItemTime color="$secondaryText" paddingBottom={0} {...props} />
);

/**
 * The checked/unchecked control at the end of a selectable row. It is an
 * avatar-sized box placed straight in the row, not inside `EndContent`, whose
 * top padding (for time labels) would push it off-center.
 */
function ListItemSelectionIndicator({
  selected,
  immutable = false,
  showUnselected = true,
}: {
  selected: boolean;
  immutable?: boolean;
  /**
   * Draw the empty circle on rows that are not picked. Turn it off where only
   * one row can be picked: a circle on every row reads as pick-many. The
   * space is still held so the row does not shift when it is picked.
   */
  showUnselected?: boolean;
}) {
  return (
    <View
      justifyContent="center"
      alignItems="center"
      height="$4xl"
      width="$4xl"
    >
      {selected || immutable ? (
        <Icon
          type="Checkmark"
          size="$xl"
          color={immutable ? '$blue' : undefined}
        />
      ) : showUnselected ? (
        <View
          borderWidth={1}
          borderRadius="$4xl"
          borderColor="$tertiaryText"
          opacity={0.6}
          height="$3xl"
          width="$3xl"
        />
      ) : null}
    </View>
  );
}

export type ListItem = typeof ListItemFrame;

export const ListItem = withStaticProperties(ListItemFrame, {
  GroupIcon: ListItemGroupIcon,
  ChannelIcon: ListItemChannelIcon,
  ContactIcon: ListItemContactIcon,
  SystemIcon: ListItemSystemIcon,
  ImageIcon: ListItemImageIcon,
  Count: ListItemCount,
  MainContent: ListItemMainContent,
  Title: ListItemTitle,
  Subtitle: ListItemSubtitle,
  SubtitleWithIcon: ListItemSubtitleWithIcon,
  SubtitleIcon: ListItemSubtitleIcon,
  PostPreview: ListItemPostPreview,
  EndContent: ListItemEndContent,
  SelectionIndicator: ListItemSelectionIndicator,
  Time: ListItemTime,
  ChatMainContent: ListItemChatMainContent,
  ChatTitle: ListItemChatTitle,
  ChatSubtitle: ListItemChatSubtitle,
  ChatEndContent: ListItemChatEndContent,
  ChatTime: ListItemChatTime,
});
