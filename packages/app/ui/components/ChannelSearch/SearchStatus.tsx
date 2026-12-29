import { makePrettyShortDate } from '@tloncorp/shared/logic';
import { LoadingSpinner, Pressable, pluralize } from '@tloncorp/ui';
import { ColorTokens } from 'tamagui';
import { SizableText, View, XStack } from 'tamagui';

import { SearchState } from './types';

export function SearchStatus({
  search,
  color,
}: {
  search: SearchState;
  color?: ColorTokens;
}) {
  const { searchComplete, errored, numResults, searchedThroughDate } = search;

  if (errored && !search.loading) {
    return (
      <XStack justifyContent="center" alignItems="center" gap="$s">
        <SizableText role="alert" size="$s" color="$negativeActionText">
          Error searching
        </SizableText>
        <Pressable
          onPress={search.retry}
          accessibilityRole="button"
          minHeight={44}
          paddingHorizontal="$m"
          justifyContent="center"
        >
          <SizableText size="$s" color="$positiveActionText">
            Retry
          </SizableText>
        </Pressable>
      </XStack>
    );
  }

  return (
    <XStack
      role="status"
      aria-live="polite"
      justifyContent="center"
      alignItems="center"
    >
      {search.loading && (
        <View marginRight="$s">
          <LoadingSpinner />
        </View>
      )}
      {numResults > 0 && (
        <SizableText size="$s" color={color ?? '$secondaryText'}>
          <SizableText size="$s" color="$primaryText" fontWeight="$xl">
            {numResults}
          </SizableText>
          {` ${pluralize(numResults, 'result')}  ·  `}
        </SizableText>
      )}
      <SearchDepthDisplay
        searchComplete={searchComplete}
        searchedThroughDate={searchedThroughDate}
        color={color}
      />
    </XStack>
  );
}

function SearchDepthDisplay({
  searchComplete,
  searchedThroughDate,
  color,
}: {
  searchComplete: boolean;
  searchedThroughDate: Date | null;
  color?: ColorTokens;
}) {
  if (searchComplete) {
    return (
      <SizableText size="$s" color={color ?? '$secondaryText'}>
        Searched all channel history
      </SizableText>
    );
  }

  if (searchedThroughDate) {
    return (
      <SizableText size="$s" color={color ?? '$secondaryText'}>
        Searched through {makePrettyShortDate(searchedThroughDate)}
      </SizableText>
    );
  }

  return (
    <SizableText size="$s" color={color ?? '$secondaryText'}>
      Searching...
    </SizableText>
  );
}

export function SearchHeadline(search: SearchState) {
  if (search.query === '') {
    return <SizableText></SizableText>;
  }
}
