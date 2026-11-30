import { LoadingSpinner, Pressable, Text } from '@tloncorp/ui';
import { useState } from 'react';
import Svg from 'react-native-svg';
import { View, XStack, YStack, useTheme } from 'tamagui';

import { useOnboardingGlyph } from '../../Onboarding/line/AvatarGlyphPicker';
import { LINE_LIST_RADIUS } from '../../Onboarding/line/LineChoiceList';
import {
  ART_TOP_GAP,
  LineIconTile,
  LineStepFrame,
} from '../../Onboarding/line/LineStepFrame';
import { LineIcon } from '../../Onboarding/line/lineIcons';
import { GlyphMark, TEXT_ROUNDING } from '../../Onboarding/line/lineKit';
import {
  ConnectArt,
  type ServiceDrawingIcon,
} from '../../Onboarding/line/onboardingArt';
import { FirstRunSheet } from './FirstRunSheet';
import {
  FIRST_RUN_STEPS,
  type ServiceAccessCopy,
  firstRunCopy,
} from './firstRunCopy';
import {
  type FeaturedRowState,
  type FeaturedService,
  type ServiceAttempt,
  featuredRowState,
} from './firstRunServices';

const copy = firstRunCopy.connect;
/** The list of services starts this far under the drawing. */
const ART_TO_BOX_GAP = 39;
const BUTTON_HEIGHT = 36;

/**
 * Connect your services. Connecting happens here: Connect opens a short
 * access sheet, then the provider; afterwards a row shows only what the
 * account's grants confirm. Contacts go straight to the system's prompt. The
 * drawing gives each service a box and a line, solid once it's connected.
 * Continue always works: it says "without connecting" until something is.
 */
export function ConnectServicesScreen({
  unavailable,
  featured,
  attempts,
  allServicesCount,
  anyConnected,
  busy = false,
  onStartConnect,
  onCheckAgain,
  onAllServices,
  onContinue,
  onBack,
  initialSheetProviderId,
}: {
  /** No way to connect for this account, or nothing to offer. */
  unavailable: boolean;
  featured: FeaturedService[];
  attempts: Record<string, ServiceAttempt | undefined>;
  /** Null while the full list is still loading. */
  allServicesCount: number | null;
  anyConnected: boolean;
  /** Another connect or disconnect is running, so new sign-ins wait. */
  busy?: boolean;
  onStartConnect: (providerId: string) => void;
  onCheckAgain: (providerId: string) => void;
  onAllServices: () => void;
  onContinue: () => void;
  onBack: () => void;
  /** Opens a service's access sheet on mount, for fixtures. */
  initialSheetProviderId?: string;
}) {
  const [sheetService, setSheetService] = useState<FeaturedService | null>(
    () =>
      featured.find((service) => service.row.id === initialSheetProviderId) ??
      null
  );
  const [sheetOpen, setSheetOpen] = useState(!!initialSheetProviderId);
  const signInInFlight = busy || Object.values(attempts).includes('connecting');

  const glyph = useOnboardingGlyph();
  const states = featured.map((service) =>
    featuredRowState(service.row, attempts[service.row.id])
  );

  const startConnect = (service: FeaturedService) => {
    if (!service.access) {
      onStartConnect(service.row.id);
      return;
    }
    setSheetService(service);
    setSheetOpen(true);
  };

  return (
    <LineStepFrame
      step={FIRST_RUN_STEPS.connect}
      onBack={onBack}
      title={copy.title}
      subtitle={copy.subtitle}
      contentGap={ART_TOP_GAP}
      primary={{
        label: anyConnected ? copy.primaryConnected : copy.primaryNone,
        onPress: onContinue,
        testID: 'first-run-primary',
      }}
      testID="first-run-connect"
      overlay={
        sheetService?.access ? (
          <ServiceAccessSheet
            displayName={sheetService.row.displayName}
            access={sheetService.access}
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            onContinue={() => {
              setSheetOpen(false);
              onStartConnect(sheetService.row.id);
            }}
          />
        ) : null
      }
    >
      {unavailable ? (
        <View
          marginHorizontal="$2xl"
          padding="$xl"
          borderRadius={LINE_LIST_RADIUS}
          borderWidth={1}
          borderColor="$border"
          accessibilityLiveRegion="polite"
          testID="first-run-connect-none"
        >
          <Text fontSize={16} lineHeight={24} color="$primaryText">
            {copy.none}
          </Text>
        </View>
      ) : (
        <>
          <ConnectArt
            glyph={glyph}
            services={featured.map((service, index) => ({
              icon: service.drawingIcon,
              connected: states[index] === 'connected',
            }))}
          />
          <YStack
            marginTop={ART_TO_BOX_GAP}
            marginHorizontal="$2xl"
            borderRadius={LINE_LIST_RADIUS}
            borderWidth={1}
            borderColor="$border"
            backgroundColor="$background"
            overflow="hidden"
          >
            {featured.map((service, index) => (
              <ServiceRow
                key={service.row.id}
                service={service}
                state={states[index]}
                last={index === featured.length - 1}
                disabled={signInInFlight}
                onConnect={() => startConnect(service)}
                onCheckAgain={() => onCheckAgain(service.row.id)}
              />
            ))}
          </YStack>
          <Pressable
            onPress={onAllServices}
            accessibilityRole="button"
            accessibilityLabel={
              allServicesCount === null
                ? copy.allServices
                : `${copy.allServices}, ${allServicesCount}`
            }
            testID="first-run-all-services"
          >
            <XStack
              height={44}
              marginTop={6}
              marginHorizontal="$2xl"
              paddingHorizontal={16}
              alignItems="center"
              justifyContent="space-between"
            >
              <Text fontSize={17} lineHeight={23} color="$primaryText">
                {copy.allServices}
              </Text>
              <AllServicesChevron />
            </XStack>
          </Pressable>
        </>
      )}
    </LineStepFrame>
  );
}

function AllServicesChevron() {
  const theme = useTheme();
  return (
    <LineIcon
      name="chevronRight"
      size={20}
      color={theme.secondaryText?.val as string}
    />
  );
}

function ServiceRow({
  service,
  state,
  last,
  disabled,
  onConnect,
  onCheckAgain,
}: {
  service: FeaturedService;
  state: FeaturedRowState;
  last: boolean;
  disabled: boolean;
  onConnect: () => void;
  onCheckAgain: () => void;
}) {
  const { row, access, summary } = service;
  const line =
    state === 'connected' && access
      ? copy.connectedLine
      : state === 'connecting'
        ? copy.connectingLine
        : state === 'cancelled'
          ? copy.cancelledLine
          : state === 'failed'
            ? copy.failedLine
            : state === 'checking'
              ? copy.checkingLine(access?.company ?? row.displayName)
              : summary;
  const lineNeedsAttention = state === 'cancelled' || state === 'failed';
  const button =
    state === 'idle'
      ? { label: copy.connectButton, onPress: onConnect }
      : state === 'cancelled' || state === 'failed'
        ? { label: copy.tryAgainButton, onPress: onConnect }
        : state === 'checking'
          ? { label: copy.checkAgainButton, onPress: onCheckAgain }
          : null;

  return (
    <XStack
      paddingTop={12}
      paddingBottom={12 - TEXT_ROUNDING}
      paddingHorizontal={16}
      alignItems="center"
      gap={14}
      borderBottomWidth={last ? 0 : 1}
      borderColor="$border"
      testID={`first-run-service-${row.id}`}
    >
      <LineIconTile>
        <LineIcon name={service.drawingIcon} />
      </LineIconTile>
      <YStack flex={1} gap={2 - TEXT_ROUNDING}>
        <Text
          fontSize={17}
          lineHeight={23}
          letterSpacing={-0.2}
          color="$primaryText"
        >
          {row.displayName}
        </Text>
        <Text
          fontSize={15}
          lineHeight={20}
          color={lineNeedsAttention ? '$primaryText' : '$secondaryText'}
          accessibilityLiveRegion="polite"
        >
          {line}
        </Text>
      </YStack>
      {state === 'connected' ? (
        <Text
          flexShrink={0}
          paddingHorizontal={2}
          fontSize={14}
          lineHeight={20}
          color="$secondaryText"
        >
          {copy.connectedBadge}
        </Text>
      ) : null}
      {state === 'checking' || state === 'connecting' ? (
        <View
          width={14}
          height={14}
          alignItems="center"
          justifyContent="center"
          accessible
          accessibilityLabel={copy.checkingA11y}
        >
          <View transform={[{ scale: 0.7 }]}>
            <LoadingSpinner size="small" color="$secondaryText" />
          </View>
        </View>
      ) : null}
      {button ? (
        <Pressable
          onPress={disabled ? undefined : button.onPress}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`${button.label} ${row.displayName}`}
          testID={`first-run-service-${row.id}-button`}
        >
          <View
            height={BUTTON_HEIGHT}
            paddingHorizontal={14}
            borderRadius={BUTTON_HEIGHT / 2}
            borderWidth={1}
            borderColor="$border"
            justifyContent="center"
            opacity={disabled ? 0.5 : 1}
          >
            <Text fontSize={15} color="$primaryText" numberOfLines={1}>
              {button.label}
            </Text>
          </View>
        </Pressable>
      ) : null}
    </XStack>
  );
}

function ServiceAccessSheet({
  displayName,
  access,
  open,
  onOpenChange,
  onContinue,
}: {
  displayName: string;
  access: ServiceAccessCopy;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
}) {
  const sheet = firstRunCopy.accessSheet;
  return (
    <FirstRunSheet
      open={open}
      onOpenChange={onOpenChange}
      title={sheet.title(displayName)}
      icon={<ServicePairIcon icon={access.drawingIcon} />}
      intro={access.intro}
      rows={[
        {
          key: 'access',
          label: sheet.accessLabel(access.accessMode),
          title: access.access,
        },
        { key: 'account', label: sheet.accountLabel, title: access.account },
        {
          key: 'disconnect',
          label: sheet.disconnectLabel,
          title: sheet.disconnectLine,
        },
      ]}
      footnote={sheet.footnote}
      primaryLabel={sheet.continue(access.company)}
      onPrimary={onContinue}
      secondaryLabel={sheet.cancel}
      onSecondary={() => onOpenChange(false)}
      testID="first-run-access-sheet"
    />
  );
}

const PAIR_TILE = 36;
const PAIR_GLYPH = 22;

/** The access sheet's header: your Sato's tile, an arrow, the service's. */
function ServicePairIcon({ icon }: { icon: ServiceDrawingIcon }) {
  const glyph = useOnboardingGlyph();
  return (
    <XStack
      alignItems="center"
      gap={12}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        width={PAIR_TILE}
        height={PAIR_TILE}
        borderRadius={7}
        borderWidth={1}
        borderColor="$primaryText"
        backgroundColor="$background"
        alignItems="center"
        justifyContent="center"
      >
        <Svg width={PAIR_GLYPH} height={PAIR_GLYPH}>
          <GlyphMark
            glyph={glyph}
            x={0}
            y={0}
            size={PAIR_GLYPH}
            variant="solid"
            lineWidth={1.1}
          />
        </Svg>
      </View>
      <Text fontSize={17} color="$secondaryText">
        ↔
      </Text>
      <LineIconTile size={PAIR_TILE + 2} radius={9}>
        <LineIcon name={icon} size={20} />
      </LineIconTile>
    </XStack>
  );
}
