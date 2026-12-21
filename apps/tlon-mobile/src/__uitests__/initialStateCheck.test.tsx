import {
  NavigationContainer,
  StackRouter,
  createNavigatorFactory,
  useNavigationBuilder,
} from '@react-navigation/native';
import { render, screen } from '@testing-library/react-native';
import { Fragment } from 'react';
import { Text } from 'react-native';

import { InitialStateCheckScreen } from '../screens/Onboarding/InitialStateCheckScreen';

jest.mock('@tloncorp/app/ui', () => {
  const { Text, View } = jest.requireActual('react-native');
  return { AppLoadingScreen: () => <Text>Loading</Text>, View };
});
jest.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ log: jest.fn(), trackEvent: jest.fn() }),
}));
jest.mock('@tloncorp/shared/db', () => {
  const item = (value: unknown) => ({
    getValue: async () => value,
    setValue: async () => {},
  });
  return {
    didClearPreviousInstall: item(true),
    signupData: item({ email: 'someone@example.com' }),
    nodeStoppedWhileLoggedIn: item(false),
    hostingUserId: item(null),
    clearSessionStorageItems: jest.fn(),
  };
});
jest.mock('../hooks/useOnboardingHelpers', () => ({
  useOnboardingHelpers: () => ({ reviveLoggedInSession: async () => false }),
}));
jest.mock('../hooks/useReviveSavedOnboarding', () => {
  const { useNavigation } = jest.requireActual('@react-navigation/native');
  return {
    useReviveSavedOnboarding: () => {
      const navigation = useNavigation();
      return async () => {
        navigation.navigate('SetNickname');
        return true;
      };
    },
  };
});

// Keeps the screens underneath mounted, as the native stack does.
function TestStack(props: any) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(
    StackRouter,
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
const Stack = createNavigatorFactory(TestStack)() as any;

test('stops loading when a revived session opens a screen on top', async () => {
  render(
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen
          name="InitialStateCheck"
          component={InitialStateCheckScreen}
        />
        <Stack.Screen name="SetNickname">
          {() => <Text>Your name</Text>}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );

  expect(screen.getByText('Loading')).toBeTruthy();
  expect(await screen.findByText('Your name')).toBeTruthy();
  expect(
    screen.queryByText('Loading', { includeHiddenElements: true })
  ).toBeNull();
});
