import { QueryClientProvider, queryClient } from '@tloncorp/shared';
import type { ShipInfo } from '@tloncorp/shared/db';
import { ToastProvider } from '@tloncorp/ui';
import { PropsWithChildren, ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';

import { ShipProvider } from '../contexts/ship';
import { LoadingSpinner, View } from '../ui';
import { ContentReferenceLoaderProvider } from '../ui/components/ContentReference/ContentReference';
import { ComponentsKitProvider } from '../ui/contexts/componentsKits/ComponentsKitProvider';
import { NowPlayingProvider } from '../ui/contexts/nowPlaying';
import { Provider as TamaguiProvider } from './';
import { TelemetryProvider } from './TelemetryProvider';

interface MigrationState {
  success: boolean;
  error: string | null;
}

interface BaseProviderStackProps {
  migrationState: MigrationState;
  initialShipInfo?: ShipInfo;
  tamaguiState?: { defaultTheme?: string };
  /** Shown while the database migrates, in place of a spinner. */
  migrationFallback?: ReactNode;
}

export function BaseProviderStack({
  tamaguiState,
  initialShipInfo,
  migrationState,
  migrationFallback,
  children,
}: PropsWithChildren<BaseProviderStackProps>) {
  return (
    <GlobalProviderStack initialShipInfo={initialShipInfo}>
      <UIProviderStack
        tamaguiState={tamaguiState}
        migrationsSucceeded={migrationState.success}
      >
        <AppProviderStack
          migrationState={migrationState}
          migrationFallback={migrationFallback}
        >
          {children}
        </AppProviderStack>
      </UIProviderStack>
    </GlobalProviderStack>
  );
}

/**
 * Providers that depend on other providers farther up the stack
 */
function AppProviderStack({
  children,
  migrationState,
  migrationFallback,
}: PropsWithChildren<
  Pick<BaseProviderStackProps, 'migrationState' | 'migrationFallback'>
>) {
  return (
    <NowPlayingProvider>
      <ToastProvider>
        <MigrationCheck {...migrationState} fallback={migrationFallback}>
          {children}
        </MigrationCheck>
      </ToastProvider>
    </NowPlayingProvider>
  );
}

/**
 * Providers required by UI components, such as Tamagui and SafeArea
 */
function UIProviderStack({
  tamaguiState,
  migrationsSucceeded,
  children,
}: PropsWithChildren<{
  tamaguiState?: { defaultTheme?: string };
  migrationsSucceeded: boolean;
}>) {
  return (
    <TamaguiProvider
      defaultTheme={tamaguiState?.defaultTheme ?? 'light'}
      migrationsSucceeded={migrationsSucceeded}
    >
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ContentReferenceLoaderProvider>
            <ComponentsKitProvider>{children}</ComponentsKitProvider>
          </ContentReferenceLoaderProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </TamaguiProvider>
  );
}

/**
 * Global logic + providers not dependent on UI
 */
function GlobalProviderStack({
  children,
  initialShipInfo,
}: PropsWithChildren<Pick<BaseProviderStackProps, 'initialShipInfo'>>) {
  return (
    <QueryClientProvider client={queryClient}>
      <TelemetryProvider>
        <ShipProvider initialShipInfo={initialShipInfo}>
          {children}
        </ShipProvider>
      </TelemetryProvider>
    </QueryClientProvider>
  );
}

function MigrationCheck({
  success,
  error,
  fallback,
  children,
}: PropsWithChildren<MigrationState & { fallback?: ReactNode }>) {
  if (!success && !error) {
    return (
      fallback ?? (
        <View
          height="100%"
          width="100%"
          justifyContent="center"
          alignItems="center"
          backgroundColor="$secondaryBackground"
        >
          <LoadingSpinner color="$primaryText" />
        </View>
      )
    );
  }
  if (error) {
    throw error;
  }
  return <>{children}</>;
}
