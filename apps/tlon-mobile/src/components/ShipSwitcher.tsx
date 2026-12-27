import { useShip } from '@tloncorp/app/contexts/ship';
import {
  ShipSwitcherContext,
  useShipSwitcher,
} from '@tloncorp/app/contexts/shipSwitcher';
import { useHandleLogout } from '@tloncorp/app/hooks/useHandleLogout';
import { useResetDb } from '@tloncorp/app/hooks/useResetDb';
import { changeShip } from '@tloncorp/app/lib/changeShip.native';
import {
  getShipDirectory,
  shipProfiles,
  type ShipDirectory,
} from '@tloncorp/app/lib/shipProfiles';
import { UrbitSigil } from '@tloncorp/ui';
import {
  addNotificationResponseReceivedListener,
  clearLastNotificationResponseAsync,
  getLastNotificationResponse,
} from 'expo-notifications';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  DeviceEventEmitter,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'tamagui';

import { checkOtherShips } from '../lib/shipAlerts';

type Selection = Parameters<typeof changeShip>[0];

function choose(selection: Selection) {
  changeShip(selection).catch((error: Error) => {
    Alert.alert('Couldn’t switch ships', error.message);
  });
}

export function ShipSwitcherProvider({ children }: { children: ReactNode }) {
  const { contactId, isLoading } = useShip();
  const [directory, setDirectory] = useState<ShipDirectory>();
  const open = useCallback(() => {
    Keyboard.dismiss();
    setDirectory(getShipDirectory());
  }, []);
  const value = useMemo(() => {
    const snapshot = getShipDirectory();
    if (!snapshot) return;
    const active = snapshot.profiles.find(
      (entry) => entry.id === snapshot.active
    );
    return {
      open,
      ship: contactId ?? (active && `~${active.ship}`),
      multiple: snapshot.profiles.length > 1,
    };
  }, [contactId, open]);

  useEffect(() => {
    if (!shipProfiles || isLoading) return;
    const frame = requestAnimationFrame(() => shipProfiles?.finishSwitch());
    return () => cancelAnimationFrame(frame);
  }, [isLoading]);

  // An unaddressed tap can arrive while adding a ship or reconnecting,
  // before the authenticated notification listener is mounted.
  useEffect(() => {
    if (isLoading || !getShipDirectory()?.separateAlerts) return;
    const handleTap = () => {
      if (getShipDirectory()?.profiles.length) open();
      void clearLastNotificationResponseAsync().catch(() => {});
    };
    const listener = addNotificationResponseReceivedListener(handleTap);
    if (getLastNotificationResponse()) handleTap();
    return () => listener.remove();
  }, [isLoading, open]);

  useEffect(() => {
    if (!shipProfiles?.consumeAlertTap || isLoading) return;
    const handleTap = () => {
      if (
        shipProfiles?.consumeAlertTap?.() &&
        getShipDirectory()?.profiles.length
      )
        open();
    };
    const listener = DeviceEventEmitter.addListener(
      'OpenShipPicker',
      handleTap
    );
    handleTap();
    return () => listener.remove();
  }, [isLoading, open]);

  useEffect(() => {
    if (!value?.multiple || isLoading) return;
    let cancelled = false;
    const check = async () => {
      if (AppState.currentState !== 'active') return;
      await checkOtherShips();
      if (!cancelled) setDirectory((old) => old && getShipDirectory());
    };
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void check();
    });
    const timer = setInterval(check, 120_000);
    void check();
    return () => {
      cancelled = true;
      subscription.remove();
      clearInterval(timer);
    };
  }, [isLoading, value?.multiple]);

  return (
    <ShipSwitcherContext.Provider value={value}>
      {children}
      {directory && (
        <ShipPicker
          directory={directory}
          onClose={() => setDirectory(undefined)}
        />
      )}
    </ShipSwitcherContext.Provider>
  );
}

// The normal Workspaces/Settings controls are unavailable on a connection,
// desk, or Hosting gate. Keep an escape there without covering the navigator.
export function ShipRecovery({
  children,
  delayed = false,
}: {
  children: ReactNode;
  delayed?: boolean;
}) {
  const switcher = useShipSwitcher();
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    if (!delayed || !switcher) return;
    const timer = setTimeout(() => setDelayElapsed(true), 1200);
    return () => clearTimeout(timer);
  }, [delayed, switcher]);
  if (
    !switcher ||
    (delayed && !delayElapsed) ||
    !getShipDirectory()?.profiles.length
  )
    return children;
  // The full-screen loading overlay holds touches until AppLoadingScreen
  // unmounts. Keep a local spinner once the recovery button is available.
  return (
    <RecoveryView open={switcher.open}>
      {delayed ? null : children}
    </RecoveryView>
  );
}

function RecoveryView({
  children,
  open,
}: {
  children: ReactNode;
  open: () => void;
}) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.fill, { backgroundColor: theme.background.val }]}>
      <View style={styles.fill}>
        {children ?? (
          <ActivityIndicator
            style={styles.fill}
            accessibilityLabel="Connecting to ship"
            color={theme.secondaryText.val}
          />
        )}
      </View>
      <Pressable
        style={[styles.recovery, { marginBottom: bottom }]}
        onPress={open}
        accessibilityRole="button"
      >
        <Text style={[styles.action, { color: theme.positiveActionText.val }]}>
          Switch ships
        </Text>
      </Pressable>
    </View>
  );
}

function ShipPicker({
  directory,
  onClose,
}: {
  directory: ShipDirectory;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const foreground = { color: theme.primaryText.val };
  const secondary = { color: theme.secondaryText.val };
  const accent = { color: theme.positiveActionText.val };
  const divider = { borderTopColor: theme.secondaryBorder.val };
  const sigilColors = {
    backgroundColor: theme.primaryText.val,
    foregroundColor: theme.background.val,
  };
  const hasHosted = directory.profiles.some(
    (profile) => profile.authType === 'hosted'
  );
  const { isAuthenticated, isLoading } = useShip();
  const resetDb = useResetDb();
  const logout = useHandleLogout({ resetDb });
  // A paused or expired login still reserves its slot. Settings may be
  // unreachable if restoring it failed before opening the navigator.
  const unavailable =
    !isLoading &&
    !isAuthenticated &&
    directory.profiles.find((profile) => profile.id === directory.active);
  const confirmLogout = (ship: string) => {
    Alert.alert(
      `Log out of ~${ship}?`,
      'This removes the saved login and local drafts for this ship on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: () => {
            onClose();
            void logout().catch((error: Error) =>
              Alert.alert('Couldn’t log out', error.message)
            );
          },
        },
      ]
    );
  };
  const select = (selection: Selection) => {
    onClose();
    choose(selection);
  };

  return (
    <Modal
      transparent
      animationType="fade"
      visible
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[styles.scrim, { backgroundColor: theme.mediaScrim.val }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close ship list"
        />
        <View
          testID="ShipPicker"
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background.val,
              paddingBottom: insets.bottom + 14,
            },
          ]}
        >
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.title, foreground]}>
              Your ships
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
            >
              <Text style={[styles.action, accent]}>Done</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.ships} keyboardShouldPersistTaps="handled">
            {directory.profiles.map(({ id, ship, authType, hasActivity }) => {
              const active = id === directory.active;
              const name = `~${ship}`;
              return (
                <Pressable
                  key={id}
                  testID={`SwitchShip-${name}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    active
                      ? onClose()
                      : select(
                          directory.adding
                            ? { remove: true, target: id }
                            : { target: id }
                        )
                  }
                  style={({ pressed }) => [
                    styles.row,
                    { opacity: pressed ? 0.55 : 1 },
                  ]}
                >
                  <View
                    style={[
                      styles.avatar,
                      { backgroundColor: sigilColors.backgroundColor },
                    ]}
                  >
                    {name.length > 14 ? (
                      <Text
                        style={[
                          styles.detail,
                          { color: sigilColors.foregroundColor },
                        ]}
                      >
                        {name.slice(-3)}
                      </Text>
                    ) : (
                      <UrbitSigil
                        contactId={name}
                        size={28}
                        renderDetail
                        colors={sigilColors}
                      />
                    )}
                  </View>
                  <View style={styles.fill}>
                    <Text
                      numberOfLines={2}
                      ellipsizeMode="middle"
                      style={[styles.name, foreground]}
                    >
                      {name}
                    </Text>
                    <Text style={[styles.detail, secondary]}>
                      {authType === 'hosted' ? 'Tlon Hosting' : 'Self-hosted'}
                      {directory.owner === id ? '  ·  Primary for push' : ''}
                    </Text>
                  </View>
                  {!active && hasActivity && (
                    <Text style={[styles.action, accent]}>New</Text>
                  )}
                  {active && (
                    <Text
                      style={[styles.check, accent]}
                      accessibilityLabel="Current ship"
                    >
                      ✓
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
          {directory.profiles.length > 1 && (
            <Text style={[styles.caption, secondary]}>
              {!directory.pushRegistered && 'Push isn’t registered yet. '}
              {directory.pushRegistered ? 'Other' : 'Self-hosted'} ships are
              checked periodically when{' '}
              {Platform.OS === 'ios' ? 'iOS' : 'Android'} allows.
            </Text>
          )}
          <View style={[styles.actions, divider]}>
            {directory.adding ? (
              <Pressable
                style={styles.add}
                onPress={() => select({ remove: true })}
                accessibilityRole="button"
              >
                <Text style={[styles.action, accent]}>Cancel sign-in</Text>
              </Pressable>
            ) : (
              <>
                <Pressable
                  testID="AddSelfHostedShip"
                  style={styles.add}
                  onPress={() => select({ adding: 'self' })}
                  accessibilityRole="button"
                >
                  <Text style={[styles.action, accent]}>
                    ＋ Add self-hosted ship
                  </Text>
                </Pressable>
                {!hasHosted && (
                  <Pressable
                    testID="AddHostedShip"
                    style={styles.add}
                    onPress={() => select({ adding: 'hosted' })}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.action, accent]}>
                      ＋ Sign in with Tlon Hosting
                    </Text>
                  </Pressable>
                )}
                {unavailable && (
                  <Pressable
                    style={styles.add}
                    onPress={() => confirmLogout(unavailable.ship)}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.action,
                        { color: theme.negativeActionText.val },
                      ]}
                    >
                      Log out of ~{unavailable.ship}
                    </Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrim: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 24,
    paddingTop: 22,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: { fontSize: 23, fontWeight: '600', letterSpacing: -0.6 },
  ships: { flexShrink: 1 },
  row: {
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
  },
  name: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 13, marginTop: 4 },
  caption: { fontSize: 13, lineHeight: 18, paddingVertical: 6 },
  check: { fontSize: 22, fontWeight: '600' },
  actions: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    marginTop: 10,
  },
  action: { fontSize: 16, fontWeight: '500' },
  add: { minHeight: 50, justifyContent: 'center' },
  recovery: { alignItems: 'center', paddingVertical: 16 },
});
