import {
  BaseNavigationContainer,
  NavigationContext,
  type ParamListBase,
  StackRouter,
  TabActions,
  TabRouter,
  createNavigationContainerRef,
  createNavigatorFactory,
  useNavigationBuilder,
} from '@react-navigation/core';
import {
  type ComponentType,
  Fragment,
  useContext,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { ReactTestRenderer, act, create } from 'react-test-renderer';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { NativeHeaderHostProvider } from './nativeHeaderContext';
import { useNativeHeaderHost } from './nativeHeaderHost';
import { useInstalledNavigationOptions } from './useInstalledNavigationOptions';

// The hook only needs the route context, which the native package re-exports
// from core. Loading the native package itself pulls in React Native.
vi.mock('@react-navigation/native', () =>
  vi.importActual('@react-navigation/core')
);

type NavigatorProps = Parameters<typeof useNavigationBuilder>[1];

function Header(_props: {
  routeName: string;
  title: string;
  transparent?: boolean;
  shown?: boolean;
}) {
  return null;
}

// Like native stack: covered routes stay mounted, and a header without a
// title option falls back to the route name.
function StackNavigator(props: NavigatorProps) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(
    StackRouter,
    props
  );

  return (
    <NavigationContent>
      {state.routes.map((route) => {
        const { title, headerTransparent, headerShown } = descriptors[route.key]
          .options as {
          title?: string;
          headerTransparent?: boolean;
          headerShown?: boolean;
        };
        return (
          <Fragment key={route.key}>
            <Header
              routeName={route.name}
              title={title ?? route.name}
              transparent={headerTransparent}
              shown={headerShown}
            />
            {descriptors[route.key].render()}
          </Fragment>
        );
      })}
    </NavigationContent>
  );
}

// Like native tabs after their first visit, every tab stays mounted.
function TabNavigator(props: NavigatorProps) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(
    TabRouter,
    props
  );

  return (
    <NavigationContent>
      {state.routes.map((route) => (
        <Fragment key={route.key}>{descriptors[route.key].render()}</Fragment>
      ))}
    </NavigationContent>
  );
}

const Stack = createNavigatorFactory(StackNavigator)();
const Tabs = createNavigatorFactory(TabNavigator)();

function HeaderOwner({ title }: { title: string }) {
  const navigation = useContext(NavigationContext);
  const options = useMemo(() => ({ title }), [title]);
  useInstalledNavigationOptions(navigation, options);
  return null;
}

const ChatList = () => <HeaderOwner title="Home" />;
const Activity = () => <HeaderOwner title="Activity" />;
const Channel = () => null;

function MainTabs() {
  return (
    <Tabs.Navigator>
      <Tabs.Screen name="ChatList" component={ChatList} />
      <Tabs.Screen name="Activity" component={Activity} />
    </Tabs.Navigator>
  );
}

const resetOptions = { title: 'reset', headerShown: false };

interface PartSpec {
  key: string;
  options: Record<string, unknown>;
  paused?: boolean;
}

function Part({ options, paused = false }: Omit<PartSpec, 'key'>) {
  const navigation = useContext(NavigationContext);
  const stableOptions = useMemo(() => options, [JSON.stringify(options)]);
  useInstalledNavigationOptions(
    navigation,
    stableOptions,
    true,
    resetOptions,
    paused
  );
  return null;
}

let setParts: (parts: PartSpec[]) => void = () => {};

// A channel screen: its parts (the chat's header, the panel over it) declare
// to the screen's host, which installs what the parts in front ask for.
function HostedScreen() {
  const navigation = useContext(NavigationContext);
  const { host } = useNativeHeaderHost(navigation);
  const [parts, set] = useState<PartSpec[]>([]);
  setParts = set;
  return (
    <NativeHeaderHostProvider value={host}>
      {parts.map(({ key, ...part }) => (
        <Part key={key} {...part} />
      ))}
    </NativeHeaderHostProvider>
  );
}

// The same parts without a host, as on every other screen.
function UnhostedScreen() {
  const [parts, set] = useState<PartSpec[]>([]);
  setParts = set;
  return (
    <>
      {parts.map(({ key, ...part }) => (
        <Part key={key} {...part} />
      ))}
    </>
  );
}

describe('useInstalledNavigationOptions', () => {
  let renderer: ReactTestRenderer | undefined;

  beforeAll(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  });

  afterAll(() => {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;
  });

  afterEach(() => {
    act(() => renderer?.unmount());
    renderer = undefined;
  });

  function renderApp() {
    const navigation = createNavigationContainerRef<ParamListBase>();
    act(() => {
      renderer = create(
        <BaseNavigationContainer ref={navigation}>
          <Stack.Navigator>
            <Stack.Screen name="MainTabs" component={MainTabs} />
            <Stack.Screen name="Channel" component={Channel} />
          </Stack.Navigator>
        </BaseNavigationContainer>
      );
    });
    return navigation;
  }

  function mainTabsHeaderTitle() {
    return renderer?.root.findByProps({ routeName: 'MainTabs' }).props.title;
  }

  it('shows the selected tab in the header the tabs share', () => {
    const navigation = renderApp();
    expect(mainTabsHeaderTitle()).toBe('Home');

    act(() => navigation.dispatch(TabActions.jumpTo('Activity')));
    expect(mainTabsHeaderTitle()).toBe('Activity');

    act(() => navigation.dispatch(TabActions.jumpTo('ChatList')));
    expect(mainTabsHeaderTitle()).toBe('Home');
  });

  it('shows the selected tab when the tabs mount under a pushed screen', () => {
    const navigation = renderApp();

    // Notification taps and deep links rebuild the stack this way, so the tabs
    // mount for the first time while the channel covers them.
    act(() =>
      navigation.resetRoot({
        index: 1,
        routes: [{ name: 'MainTabs' }, { name: 'Channel' }],
      })
    );
    expect(navigation.getCurrentRoute()?.name).toBe('Channel');
    expect(mainTabsHeaderTitle()).toBe('Home');

    act(() => navigation.goBack());
    expect(navigation.getCurrentRoute()?.name).toBe('ChatList');
    expect(mainTabsHeaderTitle()).toBe('Home');
  });

  function renderScreen(component: ComponentType) {
    act(() => {
      renderer = create(
        <BaseNavigationContainer>
          <Stack.Navigator>
            <Stack.Screen name="Screen" component={component} />
          </Stack.Navigator>
        </BaseNavigationContainer>
      );
    });
    return () => {
      const { title, transparent, shown } = renderer!.root.findByProps({
        routeName: 'Screen',
      }).props;
      return { title, transparent, shown };
    };
  }

  describe('with a native header host', () => {
    const platform = Platform.OS;
    beforeAll(() => {
      Platform.OS = 'ios';
    });
    afterAll(() => {
      Platform.OS = platform;
    });

    const chat = {
      key: 'chat',
      options: { title: 'Chat', headerShown: true, headerTransparent: true },
    };
    const panel = {
      key: 'panel',
      options: { title: 'Panel', headerShown: true },
    };
    const notes = {
      key: 'notes',
      options: { title: 'Notes', headerShown: true, headerTransparent: false },
    };
    const notebook = { key: 'notebook', options: { headerShown: false } };

    it('passes the header between a chat and the panel over it', () => {
      const header = renderScreen(HostedScreen);
      act(() => setParts([chat]));
      expect(header()).toEqual({
        title: 'Chat',
        transparent: true,
        shown: true,
      });

      act(() => setParts([{ ...chat, paused: true }, panel]));
      expect(header()).toEqual({
        title: 'Panel',
        transparent: true,
        shown: true,
      });

      act(() => setParts([chat, { ...panel, paused: true }]));
      expect(header().title).toBe('Chat');
    });

    it('keeps the header while a picked channel loads under the panel', () => {
      const header = renderScreen(HostedScreen);
      act(() => setParts([chat]));
      act(() => setParts([{ ...chat, paused: true }, panel]));
      // The chat's header unmounts while the picked one loads.
      act(() => setParts([panel]));
      expect(header()).toEqual({
        title: 'Panel',
        transparent: true,
        shown: true,
      });
    });

    it('gives a notes channel its opaque header once the panel closes', () => {
      const header = renderScreen(HostedScreen);
      act(() => setParts([chat]));
      act(() => setParts([{ ...chat, paused: true }, panel]));
      act(() => setParts([panel, { ...notes, paused: true }]));
      // Still the chat's see-through header while the panel is in front.
      expect(header().transparent).toBe(true);

      act(() => setParts([{ ...panel, paused: true }, notes]));
      expect(header()).toEqual({
        title: 'Notes',
        transparent: false,
        shown: true,
      });
    });

    it('hides the header for a channel that draws its own', () => {
      const header = renderScreen(HostedScreen);
      act(() => setParts([chat]));
      act(() => setParts([{ ...chat, paused: true }, panel]));
      act(() => setParts([{ ...panel, paused: true }, notebook]));
      expect(header().shown).toBe(false);

      // A panel drawn inline over it declares nothing, so it stays hidden.
      act(() => setParts([{ ...notebook, paused: true }]));
      expect(header().shown).toBe(false);
    });

    it('keeps what is showing when nothing is in front', () => {
      const header = renderScreen(HostedScreen);
      act(() => setParts([chat]));
      act(() => setParts([]));
      expect(header()).toEqual({
        title: 'Chat',
        transparent: true,
        shown: true,
      });
    });
  });

  it('still resets an unhosted screen when its owner goes away', () => {
    const header = renderScreen(UnhostedScreen);
    act(() => setParts([{ key: 'chat', options: { title: 'Chat' } }]));
    expect(header().title).toBe('Chat');
    act(() => setParts([]));
    expect(header()).toEqual({
      title: 'reset',
      transparent: undefined,
      shown: false,
    });
  });
});
