import { Platform, type TurboModule, TurboModuleRegistry } from 'react-native';

export type ShipLoginType = 'self' | 'hosted';

export type SavedShip = {
  id: string;
  ship: string;
  authType: ShipLoginType;
  hasActivity?: boolean;
};

export type ShipDirectory = {
  active: string;
  profiles: SavedShip[];
  adding?: ShipLoginType;
  owner?: string;
  pushRegistered?: boolean;
  separateAlerts?: boolean;
  returnTo?: string;
  switched?: boolean;
};

interface ShipProfilesSpec extends TurboModule {
  retryUnlock?(): void;
  getSnapshot(): string;
  setSession(value: string): boolean;
  cookieForURL?(url: string): string;
  refreshCookie(ship: string, url: string, cookie: string): boolean;
  select(
    target: string,
    adding: ShipLoginType | null,
    remove: boolean,
    dark: boolean
  ): Promise<void>;
  reloadAfterSelection(): void;
  finishSwitch(): void;
  consumeAlertTap?(): boolean;
  notePushRegistration(): void;
  checkActivity(notifiedPath: string, allowedPath: string): Promise<void>;
}

export const shipProfiles =
  Platform.OS === 'android' || Platform.OS === 'ios'
    ? TurboModuleRegistry.get<ShipProfilesSpec>('ShipProfiles')
    : null;

export function getShipDirectory(): ShipDirectory | undefined {
  return shipProfiles ? JSON.parse(shipProfiles.getSnapshot()) : undefined;
}

// A single FCM or APNs address must not follow the foreground ship. Registering it
// with another ship can replace the provider's existing binding.
export function canRegisterPush(directory = getShipDirectory()) {
  if (!directory) return true;
  if (directory.adding || directory.active === 'locked') return false;
  return !directory.owner || directory.active === directory.owner;
}

export function checkShipLogin(
  ship: string,
  type: ShipLoginType,
  directory = getShipDirectory(),
  cookie?: string
) {
  if (!directory) return;
  const name = ship.replace(/^~/, '');
  if (cookie && !cookie.startsWith(`urbauth-~${name}=`)) {
    throw new Error('The ship returned credentials for another identity.');
  }
  const current = directory.profiles.find(
    (entry) => entry.id === directory.active
  );
  if (current && (current.ship !== name || current.authType !== type)) {
    throw new Error('Sign out of this ship before replacing its login.');
  }
  if (directory.adding && directory.adding !== type) {
    throw new Error('Return to your ships to choose another sign-in method.');
  }
  for (const entry of directory.profiles) {
    if (entry.id === directory.active) continue;
    if (entry.ship === name) {
      throw new Error(
        `~${name} is already signed in. Select it from your ships.`
      );
    }
    if (entry.authType === 'hosted' && type === 'hosted') {
      throw new Error(
        'Only one Tlon Hosting login is supported on this device.'
      );
    }
  }
}
