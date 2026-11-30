import * as db from '@tloncorp/shared/db';
import { Icon, Text } from '@tloncorp/ui';
import { ComponentProps, PropsWithChildren } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { XStack } from 'tamagui';

import { useConversationScrollViewNativeID } from '../../contexts/scroll';
import { GlassSurface } from '../GlassSurface';
import { ScrollEdgeElementContainer } from '../ScrollEdgeElementContainer';
import {
  floatingPinnedPostBannerClearance,
  floatingPinnedPostBannerGap,
  floatingPinnedPostBannerHeight,
} from '../conversationScrollChrome';

interface PinnedPostBannerProps {
  post: db.Post;
  floating: boolean;
  floatingHeaderHeight: number;
  /** Other pinned bars between the header and this one. */
  bannersAbove?: number;
  onPressPost: (post: db.Post) => void;
  onDismiss: () => void;
}

export function PinnedPostBanner({
  post,
  floating,
  floatingHeaderHeight,
  bannersAbove,
  onPressPost,
  onDismiss,
}: PinnedPostBannerProps) {
  const author = post.author || null;
  const previewText = post.textContent?.trim() || 'Pinned post';

  return (
    <PinnedBannerChrome
      floating={floating}
      floatingHeaderHeight={floatingHeaderHeight}
      bannersAbove={bannersAbove}
    >
      <Pressable onPress={() => onPressPost(post)} style={styles.post}>
        <XStack alignItems="center" gap="$m" flex={1}>
          <Icon type="Pin" customSize={[16, 16]} color="$primaryText" />
          <Text
            size="$label/s"
            color="$primaryText"
            numberOfLines={1}
            ellipsizeMode="tail"
            flex={1}
          >
            {author
              ? `${author.customNickname || author.peerNickname || author.id}: `
              : ''}
            {previewText}
          </Text>
        </XStack>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss pinned post"
        onPress={(event) => {
          event.stopPropagation();
          onDismiss();
        }}
        hitSlop={12}
      >
        <Icon type="Close" customSize={[16, 14]} color="$tertiaryText" />
      </Pressable>
    </PinnedBannerChrome>
  );
}

/** The bar a pinned post and a project's pinned channels are drawn in. */
export function PinnedBannerChrome({
  children,
  floating,
  floatingHeaderHeight,
  bannersAbove = 0,
  paddingHorizontal = '$l',
}: PropsWithChildren<{
  floating: boolean;
  floatingHeaderHeight: number;
  bannersAbove?: number;
  paddingHorizontal?: ComponentProps<typeof XStack>['paddingHorizontal'];
}>) {
  const scrollViewNativeID = useConversationScrollViewNativeID();
  const usesFloatingChrome = floating;
  const content = (
    <XStack
      height={floatingPinnedPostBannerHeight}
      paddingHorizontal={paddingHorizontal}
      backgroundColor={usesFloatingChrome ? 'transparent' : '$background'}
      borderBottomWidth={usesFloatingChrome ? 0 : 1}
      borderBottomColor="$border"
      alignItems="center"
      gap="$m"
    >
      {children}
    </XStack>
  );

  if (!usesFloatingChrome) {
    return content;
  }

  return (
    <ScrollEdgeElementContainer
      edge="top"
      scrollViewNativeID={scrollViewNativeID}
      style={[
        styles.floating,
        {
          top:
            floatingHeaderHeight +
            floatingPinnedPostBannerGap +
            bannersAbove * floatingPinnedPostBannerClearance,
        },
      ]}
    >
      <GlassSurface glassEffectStyle="regular" style={styles.chrome}>
        {content}
      </GlassSurface>
    </ScrollEdgeElementContainer>
  );
}

const styles = StyleSheet.create({
  post: {
    flex: 1,
  },
  floating: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 20,
  },
  chrome: {
    borderRadius: 22,
    overflow: 'hidden',
  },
});
