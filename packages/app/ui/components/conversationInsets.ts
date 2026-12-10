import type { Platform } from 'react-native';

export type ConversationContentInsets = {
  top: number;
  bottom: number;
};

/** Shared geometry for floating conversation controls and list clearance. */
export const floatingChromeMetrics = {
  controlSize: 48,
  controlRadius: 24,
  rowGap: 8,
  rowPaddingHorizontal: 12,
  rowPaddingVertical: 8,
} as const;

export const floatingComposerEstimatedHeight =
  floatingChromeMetrics.controlSize +
  2 * floatingChromeMetrics.rowPaddingVertical;
export const floatingScrollControlClearance =
  floatingChromeMetrics.controlSize + floatingChromeMetrics.rowGap;
export const floatingPinnedPostBannerHeight = 44;
export const floatingPinnedPostBannerGap = 8;
export const floatingPinnedPostBannerClearance =
  floatingPinnedPostBannerHeight + floatingPinnedPostBannerGap;
/** A line of text under the header, and the space below it. */
export const floatingHeaderCaptionClearance = 28;
export const unobscuredConversationBottomGap = 8;
/**
 * Between a composer and the tab bar below it. With the composer's own
 * padding it comes to the same space as above the input when pins sit there.
 */
export const composerTabBarGap = 3;
/** Below a workspace's pins, so they sit as far above the input. */
export const composerPinsGap = 5;

export function getPostCollectionTopInset({
  contentTopInset,
  fixedLeadingContentOwnsInset,
  sharedTopInset,
}: {
  contentTopInset: number;
  fixedLeadingContentOwnsInset: boolean;
  sharedTopInset: number;
}) {
  return Math.max(
    0,
    contentTopInset - (fixedLeadingContentOwnsInset ? sharedTopInset : 0)
  );
}

export function getConversationContentInsets({
  platform,
  headerHeight,
  bottomSafeArea,
  measuredComposerHeight,
  hasFloatingComposer,
  hasBottomSafeAreaClearance,
  hasTransparentHeader,
  floatingBannersHeight,
}: {
  platform: typeof Platform.OS;
  headerHeight: number;
  bottomSafeArea: number;
  measuredComposerHeight: number | null;
  hasFloatingComposer: boolean;
  hasBottomSafeAreaClearance: boolean;
  hasTransparentHeader: boolean;
  /** What floats under the header: pinned bars, or a project's name. */
  floatingBannersHeight: number;
}): ConversationContentInsets {
  const usesNativeFloatingChrome = platform !== 'web';
  const usesIOSScrollEdgeChrome = platform === 'ios';

  return {
    top: usesIOSScrollEdgeChrome
      ? (hasTransparentHeader ? headerHeight : 0) + floatingBannersHeight
      : 0,
    bottom:
      usesNativeFloatingChrome && hasFloatingComposer
        ? (measuredComposerHeight ??
          floatingComposerEstimatedHeight + bottomSafeArea)
        : usesNativeFloatingChrome && hasBottomSafeAreaClearance
          ? bottomSafeArea + unobscuredConversationBottomGap
          : 0,
  };
}
