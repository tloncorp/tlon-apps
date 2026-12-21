import { StackActions } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type * as db from '@tloncorp/shared/db';
import { useCallback } from 'react';

import type { RootStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
import { ProjectPanelContent } from './ProjectPanelContent';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectPanel'>;

/**
 * A project's channels, as a page over the channel it was opened from. On
 * phones the chat pulls them in over itself instead (`ProjectPanelDrawer`).
 */
export function ProjectPanelScreen({ route, navigation }: Props) {
  const { groupId, channelId } = route.params;
  const { navigateToGroup } = useRootNavigation();

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      // Opened from its own URL, with nothing underneath.
      navigateToGroup(groupId);
    }
  }, [groupId, navigateToGroup, navigation]);

  const handleSelectChannel = useCallback(
    (channel: db.Channel) => {
      // Like a sidebar: the chat under the page becomes the one picked, and
      // the page closes onto it.
      const state = navigation.getState();
      const below = state.routes[state.index - 1];
      const params = { channelId: channel.id, groupId };
      if (below?.name === 'Channel') {
        navigation.dispatch({
          ...StackActions.replace('Channel', params),
          source: below.key,
          target: state.key,
        });
        navigation.goBack();
        return;
      }
      // A pinned tab's main chat stays the tab; the channel goes over it.
      navigation.goBack();
      navigation.dispatch(StackActions.push('Channel', params));
    },
    [groupId, navigation]
  );

  return (
    <ProjectPanelContent
      groupId={groupId}
      channelId={channelId}
      navigation={navigation}
      onBack={handleBack}
      onSelectChannel={handleSelectChannel}
    />
  );
}
