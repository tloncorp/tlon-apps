import { Pressable, Text } from '@tloncorp/ui';
import { ReactNode } from 'react';
import { XStack, styled, withStaticProperties, isWeb } from 'tamagui';

import { useBoundHandler } from './listItems/listItemUtils';
import { handleSelectionKey } from './selectionKeys';

const TabsWrapper = styled(XStack, {
  width: '100%',
  role: 'tablist',
  onKeyDown: isWeb ? handleSelectionKey : undefined,
});

const TabTitleComponent = styled(Text, {
  textAlign: 'center',
  paddingVertical: '$m',
  size: '$label/m',
  variants: {
    active: {
      true: {
        color: '$primaryText',
      },
      false: {
        color: '$secondaryText',
      },
    },
  } as const,
});

const TabFrame = styled(Pressable, {
  flexDirection: 'row',
  flexBasis: 1,
  flexGrow: 1,
  justifyContent: 'center',
  alignItems: 'center',
  borderBottomWidth: 1,
  borderColor: '$shadow',
  height: '$4xl',
  variants: {
    active: {
      true: {
        borderColor: '$primaryText',
      },
    },
  },
});

const TabComponent = <T extends string>({
  onTabPress,
  children,
  name,
  activeTab,
}: {
  onTabPress: (name: T) => void;
  children: ReactNode;
  name: T;
  activeTab: string;
}) => {
  const handlePress = useBoundHandler(name, onTabPress);
  return (
    <TabFrame
      active={activeTab === name}
      accessibilityRole="tab"
      accessibilityState={{ selected: activeTab === name }}
      tabIndex={isWeb ? (activeTab === name ? 0 : -1) : undefined}
      onPress={handlePress}
    >
      {children}
    </TabFrame>
  );
};

export const Tabs = withStaticProperties(TabsWrapper, {
  Tab: TabComponent,
  Title: TabTitleComponent,
});
