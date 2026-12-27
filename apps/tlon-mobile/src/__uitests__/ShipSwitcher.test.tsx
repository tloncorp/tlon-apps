import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { changeShip } from '@tloncorp/app/lib/changeShip.native';
import { getShipDirectory } from '@tloncorp/app/lib/shipProfiles';
import { appLoading } from '@tloncorp/app/ui/components/appLoading';
import { config, themes } from '@tloncorp/ui/config';
import * as notifications from 'expo-notifications';
import { useLayoutEffect } from 'react';
import { Alert, Platform, StyleSheet, Text } from 'react-native';
import { TamaguiProvider } from 'tamagui';

import { ShipRecovery, ShipSwitcherProvider } from '../components/ShipSwitcher';

let mockAuthenticated = true;
const mockLogout = jest.fn<() => Promise<void>>();
jest.mock('@tloncorp/app/contexts/ship', () => ({
  useShip: () => ({ isLoading: false, isAuthenticated: mockAuthenticated }),
}));
jest.mock('@tloncorp/app/hooks/useResetDb', () => ({
  useResetDb: () => jest.fn(),
}));
jest.mock('@tloncorp/app/hooks/useHandleLogout', () => ({
  useHandleLogout: () => mockLogout,
}));
jest.mock('@tloncorp/app/lib/changeShip.native', () => ({
  changeShip: jest.fn(),
}));
jest.mock('@tloncorp/app/lib/shipProfiles', () => ({
  getShipDirectory: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({
    remove: jest.fn(),
  })),
  getLastNotificationResponse: jest.fn(),
  clearLastNotificationResponseAsync: jest.fn(),
}));
jest.mock('../lib/shipAlerts', () => ({ checkOtherShips: async () => {} }));
jest.mock('@tloncorp/ui', () => ({ UrbitSigil: () => null }));

beforeEach(() => {
  jest.clearAllMocks();
  mockAuthenticated = true;
  mockLogout.mockResolvedValue(undefined);
  jest.mocked(notifications.getLastNotificationResponse).mockReturnValue(null);
  jest
    .mocked(notifications.clearLastNotificationResponseAsync)
    .mockResolvedValue(undefined);
  jest.mocked(changeShip).mockResolvedValue(undefined);
  jest.mocked(getShipDirectory).mockReturnValue({
    active: 'one',
    profiles: [
      { id: 'one', ship: 'zod', authType: 'hosted' },
      { id: 'two', ship: 'nec', authType: 'self', hasActivity: true },
    ],
  });
});

it('opens saved ships on an unaddressed tap during sign-in', () => {
  mockAuthenticated = false;
  jest.mocked(getShipDirectory).mockReturnValue({
    active: 'pending',
    adding: 'self',
    separateAlerts: true,
    profiles: [{ id: 'one', ship: 'zod', authType: 'hosted' }],
  });
  jest.mocked(notifications.getLastNotificationResponse).mockReturnValue({
    actionIdentifier: 'default',
  } as notifications.NotificationResponse);
  render(
    <TamaguiProvider config={config} defaultTheme="light">
      <ShipSwitcherProvider>
        <Text>Sign in</Text>
      </ShipSwitcherProvider>
    </TamaguiProvider>
  );
  expect(
    notifications.clearLastNotificationResponseAsync
  ).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByText('~zod'));
  expect(changeShip).toHaveBeenCalledWith({ remove: true, target: 'one' });
});

it('requires confirmation to free a saved login that cannot reconnect', () => {
  mockAuthenticated = false;
  const dialog = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    render(
      <TamaguiProvider config={config} defaultTheme="light">
        <ShipSwitcherProvider>
          <ShipRecovery>
            <Text>Reconnecting</Text>
          </ShipRecovery>
        </ShipSwitcherProvider>
      </TamaguiProvider>
    );
    fireEvent.press(screen.getByText('Switch ships'));
    expect(screen.queryByText('Log out of ~nec')).toBeNull();
    fireEvent.press(screen.getByText('Log out of ~zod'));
    expect(mockLogout).not.toHaveBeenCalled();
    const actions = dialog.mock.calls[0][2];
    expect(actions?.[0].style).toBe('cancel');
    act(() => {
      actions?.find((action) => action.style === 'destructive')?.onPress?.();
    });
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('ShipPicker')).toBeNull();
  } finally {
    dialog.mockRestore();
  }
});

it('handles a live notification while the authenticated app is unavailable', () => {
  const current = getShipDirectory()!;
  jest
    .mocked(getShipDirectory)
    .mockReturnValue({ ...current, separateAlerts: true });
  const remove = jest.fn<() => void>();
  const subscribe = jest.mocked(
    notifications.addNotificationResponseReceivedListener
  );
  subscribe.mockReturnValueOnce({ remove });
  const { unmount } = render(
    <TamaguiProvider config={config} defaultTheme="light">
      <ShipSwitcherProvider>
        <Text>Reconnecting</Text>
      </ShipSwitcherProvider>
    </TamaguiProvider>
  );
  expect(screen.queryByTestId('ShipPicker')).toBeNull();
  act(() => {
    subscribe.mock.calls[0][0]({
      actionIdentifier: 'default',
    } as notifications.NotificationResponse);
  });
  expect(screen.getByTestId('ShipPicker')).toBeTruthy();
  expect(
    notifications.clearLastNotificationResponseAsync
  ).toHaveBeenCalledTimes(1);
  unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

it('leaves ordinary taps for the authenticated notification listener', () => {
  jest.mocked(notifications.getLastNotificationResponse).mockReturnValue({
    actionIdentifier: 'default',
  } as notifications.NotificationResponse);
  render(
    <TamaguiProvider config={config} defaultTheme="light">
      <ShipSwitcherProvider>
        <Text>Chats</Text>
      </ShipSwitcherProvider>
    </TamaguiProvider>
  );
  expect(screen.queryByTestId('ShipPicker')).toBeNull();
  expect(
    notifications.addNotificationResponseReceivedListener
  ).not.toHaveBeenCalled();
  expect(
    notifications.clearLastNotificationResponseAsync
  ).not.toHaveBeenCalled();
});

function textColor(label: string) {
  return StyleSheet.flatten(screen.getByText(label).props.style).color;
}

it('releases the full-screen loading overlay before offering recovery', () => {
  function Loading() {
    useLayoutEffect(() => appLoading.hold(), []);
    return null;
  }
  jest.useFakeTimers();
  try {
    render(
      <TamaguiProvider config={config} defaultTheme="light">
        <ShipSwitcherProvider>
          <ShipRecovery delayed>
            <Loading />
          </ShipRecovery>
        </ShipSwitcherProvider>
      </TamaguiProvider>
    );
    expect(appLoading.getState().phase).toBe('loading');
    expect(screen.queryByText('Switch ships')).toBeNull();
    act(() => {
      jest.advanceTimersByTime(1200);
    });
    act(() => {
      jest.advanceTimersByTime(800);
    });
    expect(appLoading.getState().phase).toBe('hidden');
    expect(screen.getByLabelText('Connecting to ship')).toBeTruthy();
    fireEvent.press(screen.getByText('Switch ships'));
    expect(screen.getByTestId('ShipPicker')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it.each(['gruvbox', 'dracula', 'light'] as const)(
  'uses the active %s theme for the ship tray',
  (name) => {
    const theme = themes[name];
    render(
      <TamaguiProvider config={config} defaultTheme={name}>
        <ShipSwitcherProvider>
          <ShipRecovery>
            <Text>Disconnected</Text>
          </ShipRecovery>
        </ShipSwitcherProvider>
      </TamaguiProvider>
    );

    expect(textColor('Switch ships')).toBe(theme.positiveActionText);
    fireEvent.press(screen.getByText('Switch ships'));
    const os = Platform.OS === 'ios' ? 'iOS' : 'Android';
    expect(screen.getByText(new RegExp('when ' + os + ' allows'))).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('ShipPicker').props.style)
    ).toMatchObject({
      backgroundColor: theme.background,
    });
    expect(textColor('~zod')).toBe(theme.primaryText);
    expect(screen.queryByText('Log out of ~zod')).toBeNull();
    expect(textColor('Self-hosted')).toBe(theme.secondaryText);
    expect(textColor('Done')).toBe(theme.positiveActionText);
    expect(textColor('New')).toBe(theme.positiveActionText);
    expect(textColor('✓')).toBe(theme.positiveActionText);
  }
);
