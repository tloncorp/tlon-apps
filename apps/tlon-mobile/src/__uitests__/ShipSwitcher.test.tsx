import { expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { config, themes } from '@tloncorp/ui/config';
import { Platform, StyleSheet, Text } from 'react-native';
import { TamaguiProvider } from 'tamagui';

import { ShipRecovery, ShipSwitcherProvider } from '../components/ShipSwitcher';

jest.mock('@tloncorp/app/contexts/ship', () => ({
  useShip: () => ({ contactId: '~zod', isLoading: false }),
}));
jest.mock('@tloncorp/app/lib/changeShip.native', () => ({}));
jest.mock('@tloncorp/app/lib/shipProfiles', () => ({
  getShipDirectory: () => ({
    active: 'one',
    profiles: [
      { id: 'one', ship: 'zod', authType: 'hosted' },
      { id: 'two', ship: 'nec', authType: 'self', hasActivity: true },
    ],
  }),
}));
jest.mock('../lib/shipAlerts', () => ({ checkOtherShips: async () => {} }));
jest.mock('@tloncorp/ui', () => ({ UrbitSigil: () => null }));

function textColor(label: string) {
  return StyleSheet.flatten(screen.getByText(label).props.style).color;
}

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
    expect(textColor('Self-hosted')).toBe(theme.secondaryText);
    expect(textColor('Done')).toBe(theme.positiveActionText);
    expect(textColor('New')).toBe(theme.positiveActionText);
    expect(textColor('✓')).toBe(theme.positiveActionText);
  }
);
