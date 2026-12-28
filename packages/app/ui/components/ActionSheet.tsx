import { FocusScope } from '@tamagui/focus-scope';
import {
  ActionSheetContext,
  Icon,
  IconType,
  Pressable,
  Sheet,
  useCopy,
  useIsWindowNarrow,
} from '@tloncorp/ui';
import {
  Children,
  ComponentProps,
  Fragment,
  PropsWithChildren,
  ReactElement,
  ReactNode,
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Dialog,
  Popover,
  ScrollView,
  SheetProps,
  View,
  VisuallyHidden,
  XStack,
  YStack,
  createStyledContext,
  getTokenValue,
  styled,
  withStaticProperties,
} from 'tamagui';

import { useSheetBottomInset } from '../hooks/useSheetBottomInset';
import {
  BottomSheetScrollView,
  BottomSheetWrapper,
} from './BottomSheetWrapper';
import { BottomSheetWrapperProps } from './BottomSheetWrapper.types';
import { ExpoUISheet } from './ExpoUISheet';
import { ListItem } from './ListItem';
import { labelPopover, useDialogFocus } from './useDialogFocus';

type Accent = 'positive' | 'negative' | 'neutral' | 'disabled';

export type Action = {
  title: string;
  description?: string;
  action?: () => void;
  disabled?: boolean;
  selected?: boolean;
  render?: (props: ActionRenderProps) => ReactElement;
  endIcon?: IconType | ReactElement;
  startIcon?: IconType | ReactElement;
  accent?: Accent;
  testID?: string;
};

export type ActionRenderProps = {
  action: Action;
};

export type ActionGroup = {
  accent: Accent;
  actions: Action[];
};

export type CreateActionInput = Action | false | null | undefined;
export type CreateActionGroupsInput =
  | [Accent, ...CreateActionInput[]]
  | false
  | null
  | undefined;

export function createActionGroups(
  ...inputs: CreateActionGroupsInput[]
): ActionGroup[] {
  return inputs
    .filter((input): input is [Accent, ...CreateActionInput[]] => !!input)
    .map(([accent, ...actions]) => createActionGroup(accent, ...actions));
}

export function createActionGroup(
  accent: Accent,
  ...actions: CreateActionInput[]
): ActionGroup {
  return { accent, actions: actions.filter((a): a is Action => !!a) };
}

export function createCopyAction({
  title,
  description,
  copyText,
}: {
  title: string;
  description?: string;
  copyText: string;
}): Action {
  return {
    title,
    description: description ?? copyText,
    render: (props) => (
      <ActionSheet.CopyAction {...props} copyText={copyText} />
    ),
  };
}

type AdaptiveMode = 'sheet' | 'dialog' | 'popover';

type ActionSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  trigger?: ReactNode;
  mode?: AdaptiveMode;
  dialogContentProps?: ComponentProps<typeof Dialog.Content>;
  /**
   * Dialog mode scrolls its whole body by default. Set to false for content
   * that fills the dialog and scrolls internally, so a footer below the list
   * stays pinned to the bottom of the dialog.
   */
  dialogScrollEnabled?: boolean;
  closeButton?: boolean;
  /** Compact spacing for headerless action menus, not forms. */
  compact?: boolean;
  footerComponent?: React.FC<any>;
  /** Render this sheet's content with Expo UI's native platform components. */
  nativeExpoUI?: boolean;
  /** Fires after the native Expo UI dismissal animation completes. */
  onNativeDismissed?: () => void;
};

const useAdaptiveMode = (mode?: AdaptiveMode) => {
  const isWindowNarrow = useIsWindowNarrow();

  // On mobile, always use sheet regardless of specified mode
  if (isWindowNarrow) {
    return 'sheet';
  }

  // On desktop, use specified mode or default to dialog
  return mode ?? 'dialog';
};

export const DESKTOP_FLYOUT_MIN_WIDTH = 300;

export const desktopFlyoutPopoverProps = {
  allowFlip: true,
  placement: 'top-end',
  offset: -12,
} as const;

export const desktopFlyoutContentProps = {
  elevate: true,
  zIndex: 1000000,
  position: 'relative',
  padding: 1,
  borderRadius: '$2xl',
  borderColor: '$border',
  borderWidth: 1,
  backgroundColor: '$background',
  shadowColor: '$shadow',
  shadowOpacity: 0.24,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  minWidth: DESKTOP_FLYOUT_MIN_WIDTH,
  overflow: 'hidden',
} as const;

// The iOS sheet draws its close button in the top-trailing corner and keeps
// content below the button's 52pt area (8pt inset plus a 44pt frame, see
// patches/@expo__ui). A header at the top of the sheet moves up into that
// area and lines up with the chat options header: title about 35pt from the
// top of the sheet, first group about 111pt. Content in a scroll view stays
// below the button, since the scroll view would clip anything moved above it.
const CloseButtonRowContext = createContext(false);
// True inside an Android sheet that shows the native drag handle.
const HandleStripContext = createContext(false);
const CompactContext = createContext(false);
const closeButtonClearance = 52;
const closeButtonRowTop = 34;
const closeButtonRowTrailingInset = 44;
const closeButtonRowBottomGap = 5;

// Main component

const ActionSheetComponent = ({
  open,
  onOpenChange,
  title,
  trigger,
  mode: forcedMode,
  children,
  dialogContentProps,
  dialogScrollEnabled = true,
  closeButton,
  compact = false,
  footerComponent,
  nativeExpoUI = false,
  onNativeDismissed,
  onDidOpen,
  unmountOnClose,
  ...props
}: PropsWithChildren<
  ActionSheetProps &
    SheetProps &
    Pick<
      BottomSheetWrapperProps,
      'enableContentPanningGesture' | 'unmountOnClose' | 'onDidOpen'
    >
>) => {
  const mode = useAdaptiveMode(forcedMode);
  const dialogFocus = useDialogFocus();
  const isInsideSheet = useContext(ActionSheetContext).isInsideSheet;
  const nativePresentation =
    Platform.OS !== 'web' &&
    mode === 'sheet' &&
    nativeExpoUI &&
    !isInsideSheet &&
    !footerComponent;
  const [hasOpened, setHasOpened] = useState(open);
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const maxHeight = useMemo(
    () => height - bottom - getTokenValue('$2xl'),
    [height, bottom]
  );
  const popoverMaxHeight = useMemo(
    () => Math.min(maxHeight, height * 0.5),
    [maxHeight, height]
  );

  const actionSheetContextValue = useMemo(
    () => ({
      isInsideSheet: true,
      mode,
      nativePresentation,
    }),
    [mode, nativePresentation]
  );

  // listen for escape key to close the sheet
  // this is helpful for e2e tests
  useEffect(() => {
    if (Platform.OS === 'web' && mode === 'sheet') {
      const handleEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          onOpenChange(false);
        }
      };
      if (open) {
        window.addEventListener('keydown', handleEscape);
        return () => window.removeEventListener('keydown', handleEscape);
      }

      return () => {
        window.removeEventListener('keydown', handleEscape);
      };
    }
  }, [mode, onOpenChange, open]);

  if (!hasOpened && open) {
    setHasOpened(true);
  }

  // Sheets/dialogs are heavy; we don't want to render until we need to
  if (!hasOpened && trigger === undefined) {
    return null;
  }

  if (mode === 'popover') {
    return (
      <Popover
        open={open}
        onOpenChange={onOpenChange}
        {...desktopFlyoutPopoverProps}
      >
        {trigger ? <Popover.Trigger asChild>{trigger}</Popover.Trigger> : null}
        <Popover.Content
          onOpenAutoFocus={dialogFocus.onMountAutoFocus}
          onCloseAutoFocus={dialogFocus.onUnmountAutoFocus}
          {...desktopFlyoutContentProps}
          ref={labelPopover(title ?? 'Actions')}
          maxHeight={popoverMaxHeight}
        >
          <ScrollView
            minWidth={DESKTOP_FLYOUT_MIN_WIDTH}
            maxHeight={popoverMaxHeight - 32}
            showsVerticalScrollIndicator={true}
          >
            <ActionSheetContext.Provider value={actionSheetContextValue}>
              {children}
            </ActionSheetContext.Provider>
          </ScrollView>
        </Popover.Content>
      </Popover>
    );
  }

  if (mode === 'dialog') {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal render="div" aria-modal={undefined}>
          <Dialog.Overlay
            backgroundColor="$darkOverlay"
            key="overlay"
            opacity={0.5}
          />
          <Dialog.FocusScope {...dialogFocus}>
            <Dialog.Content
              aria-describedby={undefined}
              borderWidth={1}
              borderColor="$border"
              borderRadius={'$2xl'}
              padding={0}
              width="50%"
              maxWidth={800}
              minWidth={400}
              key="content"
              // prevent the modal from going off screen
              maxHeight={maxHeight}
              marginVertical="$2xl"
              overflow="hidden"
              {...dialogContentProps}
            >
              <VisuallyHidden>
                <Dialog.Title aria-label={title ?? 'Actions'} />
              </VisuallyHidden>
              {closeButton && (
                <XStack
                  justifyContent="center"
                  alignItems="center"
                  position="absolute"
                  width="$3xl"
                  height={44}
                  top="$l"
                  right="$m"
                  zIndex={1}
                  cursor="pointer"
                >
                  <Dialog.Close
                    aria-label="Close"
                    padding={0}
                    backgroundColor="transparent"
                    borderWidth={0}
                    cursor="pointer"
                  >
                    <Icon type="Close" size="$m" />
                  </Dialog.Close>
                </XStack>
              )}
              {dialogScrollEnabled ? (
                <ScrollView flex={1} showsVerticalScrollIndicator={true}>
                  <ActionSheetContext.Provider value={actionSheetContextValue}>
                    {children}
                  </ActionSheetContext.Provider>
                </ScrollView>
              ) : (
                <YStack flex={1}>
                  <ActionSheetContext.Provider value={actionSheetContextValue}>
                    {children}
                  </ActionSheetContext.Provider>
                </YStack>
              )}
              {footerComponent && footerComponent({})}
            </Dialog.Content>
          </Dialog.FocusScope>
        </Dialog.Portal>
      </Dialog>
    );
  }

  // Use BottomSheetWrapper for native platforms, Sheet for web
  const useBottomSheet = Platform.OS !== 'web';

  const sheetContent = nativePresentation ? (
    <ExpoUISheet
      open={open}
      onOpenChange={onOpenChange}
      onDismiss={onNativeDismissed}
    >
      <ActionSheetContext.Provider value={actionSheetContextValue}>
        {children}
      </ActionSheetContext.Provider>
    </ExpoUISheet>
  ) : useBottomSheet ? (
    <BottomSheetWrapper
      open={open}
      onOpenChange={onOpenChange}
      onDidOpen={onDidOpen}
      onDismiss={onNativeDismissed}
      dismissOnSnapToBottom={true}
      snapPoints={props.snapPoints}
      snapPointsMode={props.snapPointsMode as any}
      showHandle={true}
      showCloseButton={compact ? false : undefined}
      enablePanDownToClose={true}
      enableContentPanningGesture={props.enableContentPanningGesture}
      footerComponent={footerComponent}
      unmountOnClose={unmountOnClose}
    >
      <ActionSheetContext.Provider value={actionSheetContextValue}>
        <CloseButtonRowContext.Provider
          value={Platform.OS === 'ios' && !compact}
        >
          <HandleStripContext.Provider
            value={
              Platform.OS === 'android' &&
              props.enableContentPanningGesture !== false
            }
          >
            {forcedMode === 'popover' ? (
              <ActionSheet.ScrollableContent>
                <ActionSheet.ContentBlock>{children}</ActionSheet.ContentBlock>
              </ActionSheet.ScrollableContent>
            ) : (
              children
            )}
          </HandleStripContext.Provider>
        </CloseButtonRowContext.Provider>
      </ActionSheetContext.Provider>
    </BottomSheetWrapper>
  ) : (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      dismissOnSnapToBottom
      snapPointsMode="fit"
      transition="quick"
      handleDisableScroll
      {...props}
      modal={props.modal}
    >
      <Sheet.Overlay transition="quick" />
      <Sheet.Frame pressStyle={{}}>
        {/* Sheet.Frame copies its props onto a decorative overflow cover. */}
        <FocusScope enabled={open} loop trapped={open}>
          <YStack
            flexGrow={1}
            flexShrink={1}
            role="dialog"
            aria-label={title ?? 'Actions'}
            aria-modal={props.modal}
            {...(!open && { inert: true, 'aria-hidden': true })}
          >
            <Sheet.Handle />
            <ActionSheetContext.Provider value={actionSheetContextValue}>
              {forcedMode === 'popover' ? (
                <ActionSheet.ScrollableContent>
                  <ActionSheet.ContentBlock>
                    {children}
                  </ActionSheet.ContentBlock>
                </ActionSheet.ScrollableContent>
              ) : (
                children
              )}
            </ActionSheetContext.Provider>
            {footerComponent && footerComponent({})}
          </YStack>
        </FocusScope>
      </Sheet.Frame>
    </Sheet>
  );

  return (
    <>
      {trigger}
      {(useBottomSheet || hasOpened) && sheetContent}
    </>
  );
};

// Header

const ActionSheetHeaderFrame = styled(View, {
  name: 'ActionSheetHeader',
  paddingHorizontal: '$xl',
});

const ActionSheetHeader = ActionSheetHeaderFrame.styleable<{
  /** Inset both sides to clear the close button, for content centered on the sheet. */
  centered?: boolean;
  /**
   * The header starts where an icon or avatar starts rather than where text
   * does. A row is a box 16 from the sheet edge; text starts 24 inside it and
   * an icon 12, which puts the icon at 28 and the text beside it at 88.
   */
  leadingIcon?: boolean;
}>(({ children, centered, leadingIcon, ...props }, ref) => {
  // Moves the row from below the close button up into its row.
  const closeButtonOffset = useContext(CloseButtonRowContext)
    ? closeButtonRowTop - closeButtonClearance
    : 0;
  const underHandleStrip = useContext(HandleStripContext);
  return (
    <ActionSheetHeaderFrame
      {...(closeButtonOffset
        ? {
            // The row sits inside ListItem's padding.
            marginTop: closeButtonOffset - getTokenValue('$l', 'space'),
            marginBottom: closeButtonRowBottomGap,
            paddingRight: closeButtonRowTrailingInset,
            ...(centered ? { paddingLeft: closeButtonRowTrailingInset } : null),
          }
        : underHandleStrip
          ? // Android's handle strip is 48 tall and already leaves room under
            // the handle, so the row gives up its own padding above.
            { marginTop: -getTokenValue('$l', 'space') }
          : null)}
      {...props}
      ref={ref}
    >
      <ListItem
        paddingHorizontal="$2xl"
        {...(leadingIcon ? { paddingLeft: '$l' } : null)}
      >
        {children}
      </ListItem>
    </ActionSheetHeaderFrame>
  );
});

// Content wrappers

const ActionSheetContent = YStack.styleable((props, ref) => {
  const contentStyle = useContentStyle();
  return <YStack {...contentStyle} {...props} ref={ref} />;
});

const ActionSheetScrollableContent = forwardRef<
  typeof BottomSheetScrollView,
  ComponentProps<typeof Sheet.ScrollView>
>(({ ...props }, ref) => {
  const contentStyle = useContentStyle();
  const useBottomSheet = Platform.OS !== 'web';
  const { mode } = useContext(ActionSheetContext);

  // Sheet.ScrollView requires a <Sheet> ancestor, which only exists in 'sheet'
  // mode. In popover/dialog mode the ActionSheet already wraps content in a
  // ScrollView, so render a plain padded container instead of an unprovided
  // (and redundant) sheet scroll view.
  if (!useBottomSheet && mode !== 'sheet') {
    return (
      <View paddingBottom={contentStyle.paddingBottom} {...(props as any)} />
    );
  }

  // Use BottomSheetScrollView for native platforms
  if (useBottomSheet) {
    const { children, ...scrollProps } = props;
    return (
      <BottomSheetScrollView
        ref={ref as any}
        style={{ flex: 1 }}
        contentContainerStyle={contentStyle as any}
        alwaysBounceVertical={false}
        automaticallyAdjustsScrollIndicatorInsets={false}
        scrollIndicatorInsets={{
          top: 0,
          bottom: contentStyle.paddingBottom as number,
        }}
        {...(scrollProps as any)}
      >
        <CloseButtonRowContext.Provider value={false}>
          {children}
        </CloseButtonRowContext.Provider>
      </BottomSheetScrollView>
    );
  }

  // Use Tamagui ScrollView for web
  return (
    <Sheet.ScrollView
      ref={ref as any}
      flex={1}
      alwaysBounceVertical={false}
      automaticallyAdjustsScrollIndicatorInsets={false}
      contentContainerStyle={contentStyle}
      scrollIndicatorInsets={{
        top: 0,
        bottom: contentStyle.paddingBottom,
      }}
      {...props}
    />
  );
});

ActionSheetScrollableContent.displayName = 'ActionSheetScrollableContent';

const useContentStyle = () => {
  const sheetBottomInset = useSheetBottomInset();
  const isWindowNarrow = useIsWindowNarrow();
  const compact = useContext(CompactContext);
  return {
    paddingBottom: compact
      ? sheetBottomInset + getTokenValue('$l', 'space')
      : isWindowNarrow
        ? sheetBottomInset + getTokenValue('$2xl', 'size')
        : getTokenValue('$xl', 'size'),
  };
};

// Content blocks

/**
 * Generic content block
 */
const ActionSheetContentBlock = styled(View, {
  name: 'ActionSheetContentBlock',
  padding: '$xl',
  variants: {
    form: {
      true: { paddingHorizontal: '$2xl' },
      firstBlock: {
        paddingHorizontal: '$2xl',
        paddingTop: 0,
      },
    },
  } as const,
});

const ActionSheetFormBlock = styled(ActionSheetContentBlock, {
  paddingHorizontal: '$2xl',
});

// Action groups

/**
 * Action group content is tinted depending on the type action.
 * We use this context to pass the accent type down to the child components.
 */
const ActionSheetActionGroupContext = createStyledContext<{
  borderless: boolean;
  accent: Accent;
}>({
  borderless: false,
  accent: 'neutral',
});

const ActionSheetActionGroupFrame = styled(ActionSheetContentBlock, {
  name: 'ActionSheetActionGroupFrame',
  context: ActionSheetActionGroupContext,
  $gtSm: {
    paddingHorizontal: '$m',
  },
  variants: {
    accent: {
      positive: {
        borderColor: '$positiveBorder',
      },
      negative: {
        borderColor: '$negativeBorder',
      },
      neutral: {
        borderColor: '$border',
      },
      disabled: {
        borderColor: '$border',
      },
    },
  } as const,
});

/**
 * Render children, adding separator lines between them.
 */
const ActionSheetActionGroup = ActionSheetActionGroupFrame.styleable<{
  contentProps?: ComponentProps<typeof ActionSheetActionGroupContent>;
}>(({ contentProps, ...props }, ref) => {
  const actions = Children.toArray(props.children);
  const compact = useContext(CompactContext);
  return (
    <ActionSheetActionGroupFrame
      {...(compact
        ? {
            paddingHorizontal: '$l',
            paddingTop: '$m',
            paddingBottom: 0,
            $gtSm: { paddingHorizontal: '$l' },
          }
        : null)}
      {...props}
      ref={ref}
      accessible={false}
    >
      <ActionSheetActionGroupContent
        {...(compact ? { backgroundColor: '$background' } : null)}
        {...contentProps}
        accessible={false}
      >
        {actions.map((c, index) => (
          <Fragment key={index}>
            {c}
            {index < actions.length - 1 && (
              <ActionSheetActionGroupSeparator key={'separator-' + index} />
            )}
          </Fragment>
        ))}
      </ActionSheetActionGroupContent>
    </ActionSheetActionGroupFrame>
  );
});

const ActionSheetActionGroupSeparator = styled(View, {
  name: 'ActionSheetActionGroupSeparator',
  height: 1,
  backgroundColor: '$secondaryBorder',
  width: '100%',
});

const ActionSheetActionGroupContent = styled(YStack, {
  name: 'ActionSheetActionGroupContent',
  context: ActionSheetActionGroupContext,
  borderRadius: '$xl',
  borderWidth: 1,
  borderColor: '$border',
  overflow: 'hidden',
  variants: {
    accent: {
      positive: {
        borderColor: '$positiveBorder',
      },
      negative: {
        borderColor: '$negativeBorder',
      },
      neutral: {
        borderColor: '$border',
      },
      disabled: {
        borderColor: '$secondaryBorder',
      },
    },
    borderless: {
      true: {},
      false: {},
    },
  } as const,
});

// Single action row

const ActionSheetActionFrame = styled(ListItem, {
  name: 'ActionSheetActionFrame',
  context: ActionSheetActionGroupContext,
  borderRadius: 0,
  paddingHorizontal: '$2xl',
  paddingVertical: '$l',
  alignItems: 'center',
  $gtSm: {
    paddingHorizontal: '$l',
    paddingVertical: '$m',
  },
  cursor: 'pointer',
  variants: {
    type: {
      positive: {
        backgroundColor: '$positiveBackground',
      },
      negative: {
        backgroundColor: '$negativeBackground',
      },
      neutral: {},
      disabled: {},
      selected: {
        backgroundColor: '$positiveBackground',
      },
    },
  } as const,
});

const ActionSheetActionTitle = styled(ListItem.Title, {
  context: ActionSheetActionGroupContext,
  variants: {
    accent: {
      positive: {
        color: '$positiveActionText',
      },
      negative: {
        color: '$negativeActionText',
      },
      neutral: {
        color: '$primaryText',
      },
      disabled: {
        color: '$tertiaryText',
      },
    },
  } as const,
});

const ActionSheetActionDescription = styled(ListItem.Subtitle, {
  context: ActionSheetActionGroupContext,
  maxWidth: '100%',
  $gtSm: {
    maxWidth: '100%',
  },
  variants: {
    accent: {
      positive: {
        color: '$positiveActionText',
      },
      negative: {
        color: '$negativeActionText',
      },
      neutral: {},
    },
  } as const,
});

const ActionSheetActionContent = styled(YStack, {
  name: 'ActionSheetMainContent',
  flex: 1,
  justifyContent: 'space-evenly',
  height: '$4xl',
});

const ActionSheetAction = ActionSheetActionFrame.styleable<{
  action: Action;
  testID?: string;
}>(({ action, testID, ...props }, ref) => {
  const accent: Accent = useContext(ActionSheetActionGroupContext).accent;

  const handlePress = useCallback(() => {
    if (accent !== 'disabled' && !action.disabled && action.action) {
      action.action();
    }
  }, [action, accent]);

  const pressStyle = useMemo(() => {
    if (action.accent === 'positive') {
      return { backgroundColor: '$positiveBackground' };
    }
    if (action.accent === 'negative') {
      return { backgroundColor: '$negativeBackground' };
    }
    return { backgroundColor: '$secondaryBackground' };
  }, [action.accent]);

  if (action.render) {
    return action.render({ action });
  }

  return (
    <Pressable
      onPress={handlePress}
      pressStyle={pressStyle}
      testID={testID}
      accessible
      accessibilityRole="button"
      disabled={accent === 'disabled' || action.disabled || !action.action}
      accessibilityLabel={action.title}
    >
      <ActionSheetActionFrame
        type={
          action.selected
            ? 'selected'
            : action.disabled
              ? 'disabled'
              : (action.accent ?? accent)
        }
        accessible={false}
        ref={ref}
        {...props}
      >
        {action.startIcon &&
          resolveIcon(action.startIcon, action.accent ?? accent)}
        <ActionSheetActionContent>
          <ActionSheet.ActionTitle accent={action.accent ?? accent}>
            {action.title}
          </ActionSheet.ActionTitle>
          {action.description && (
            <ActionSheet.ActionDescription>
              {action.description}
            </ActionSheet.ActionDescription>
          )}
        </ActionSheetActionContent>
        {action.endIcon && (
          <ListItem.EndContent>
            {resolveIcon(action.endIcon, action.accent ?? accent)}
          </ListItem.EndContent>
        )}
      </ActionSheetActionFrame>
    </Pressable>
  );
});

function resolveIcon(icon: IconType | ReactElement, accent: Accent) {
  if (typeof icon === 'string') {
    return <ActionSheetActionIcon accent={accent} type={icon} />;
  }
  return icon;
}

const ActionSheetActionIcon = styled(Icon, {
  size: '$m',
  context: ActionSheetActionGroupContext,
  variants: {
    accent: {
      positive: {
        color: '$positiveActionText',
      },
      negative: {
        color: '$negativeActionText',
      },
      neutral: {},
      disabled: {
        color: '$tertiaryText',
      },
    },
    borderless: {
      true: {},
      false: {},
    },
  } as const,
});

// Higher-level prefabs

export const SimpleActionSheetHeader = ({
  title,
  subtitle,
  subtitleLines = 1,
  icon,
  alignWithAvatars = false,
}: {
  title?: string | null;
  subtitle?: string;
  subtitleLines?: number;
  icon?: ReactElement;
  /**
   * Starts a title that has no icon where an icon would start, for a sheet
   * whose rows lead with avatars. The title then shares their left edge.
   */
  alignWithAvatars?: boolean;
}) => {
  const isWindowNarrow = useIsWindowNarrow();
  return (
    <ActionSheet.Header leadingIcon={!!icon || alignWithAvatars}>
      {icon ? icon : null}
      <ListItem.MainContent
        height={subtitleLines > 1 ? 'auto' : undefined}
        alignItems={isWindowNarrow ? 'flex-start' : 'center'}
      >
        <ListItem.Title>{title}</ListItem.Title>
        {subtitle ? (
          <ListItem.Subtitle
            color="$secondaryText"
            numberOfLines={subtitleLines}
          >
            {subtitle}
          </ListItem.Subtitle>
        ) : null}
      </ListItem.MainContent>
    </ActionSheet.Header>
  );
};

export const SimpleActionSheet = ({
  open,
  onOpenChange,
  title,
  subtitle,
  icon,
  actions,
  accent,
  modal,
}: {
  title?: string;
  subtitle?: string;
  icon?: ReactElement;
  actions: Action[];
  accent?: Accent;
  modal?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  return (
    <ActionSheet
      open={open}
      onOpenChange={onOpenChange}
      modal={modal}
      title={title}
      compact={!title && !subtitle}
    >
      {title || subtitle ? (
        <SimpleActionSheetHeader
          title={title}
          subtitle={subtitle}
          icon={icon}
        />
      ) : null}
      <ActionSheet.Content>
        <ActionSheet.ActionGroup accent={accent ?? 'neutral'}>
          {actions.map((action, index) => (
            <ActionSheet.Action
              key={index}
              action={action}
              testID={action.testID}
            />
          ))}
        </ActionSheet.ActionGroup>
      </ActionSheet.Content>
    </ActionSheet>
  );
};

export const SimpleActionGroupList = ({
  actionGroups,
}: {
  actionGroups: ActionGroup[];
}) => {
  return actionGroups.map((group, i) => {
    return (
      <ActionSheet.ActionGroup key={i} accent={group.accent}>
        {group.actions.map((action, index) => (
          <ActionSheet.Action
            key={index}
            action={action}
            testID={action.testID ?? `ActionSheetAction-${action.title}`}
          />
        ))}
      </ActionSheet.ActionGroup>
    );
  });
};

function ActionSheetCopyAction({
  action,
  copyText,
  ...props
}: ComponentProps<typeof ActionSheetAction> & { copyText: string }) {
  const { doCopy, didCopy } = useCopy(copyText);
  const resolvedAction: Action = useMemo(
    () => ({
      title: action.title,
      description: action.description,
      action: doCopy,
      startIcon: action.startIcon,
      // A row that already leads with a copy icon only shows the checkmark.
      endIcon: didCopy
        ? 'Checkmark'
        : action.startIcon === 'Copy'
          ? undefined
          : 'Copy',
    }),
    [action.title, action.description, action.startIcon, doCopy, didCopy]
  );
  return <ActionSheetAction {...props} action={resolvedAction} />;
}

function ContextualActionSheet(
  props: ComponentProps<typeof ActionSheetComponent>
) {
  return (
    <CompactContext.Provider value={props.compact ?? false}>
      <ActionSheetComponent {...props} />
    </CompactContext.Provider>
  );
}

export const ActionSheet = withStaticProperties(ContextualActionSheet, {
  // Building blocks
  Header: ActionSheetHeader,
  Content: ActionSheetContent,
  ScrollableContent: ActionSheetScrollableContent,
  ContentBlock: ActionSheetContentBlock,
  FormBlock: ActionSheetFormBlock,
  ActionGroup: ActionSheetActionGroup,
  Action: ActionSheetAction,
  ActionContent: ActionSheetActionContent,
  ActionFrame: ActionSheetActionFrame,
  ActionIcon: ActionSheetActionIcon,
  ActionGroupContent: ActionSheetActionGroupContent,
  ActionGroupFrame: ActionSheetActionGroupFrame,
  ActionTitle: ActionSheetActionTitle,
  ActionDescription: ActionSheetActionDescription,
  // Prefab components -- used in simple/common applications
  Simple: SimpleActionSheet,
  SimpleHeader: SimpleActionSheetHeader,
  SimpleActionGroupList: SimpleActionGroupList,
  CopyAction: ActionSheetCopyAction,
});
