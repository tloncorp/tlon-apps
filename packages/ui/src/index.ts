// Layout constants
export const DESKTOP_TOPLEVEL_SIDEBAR_WIDTH = 48;
export const DESKTOP_SIDEBAR_WIDTH = 325;
/** The workspace icons that stand in for the chat list beside a workspace. */
export const DESKTOP_WORKSPACE_RAIL_WIDTH = 68;
export const DESKTOP_WORKSPACE_PANEL_WIDTH = 260;
/** The centered column of a chat in a wide window. */
export const DESKTOP_CHAT_MAX_WIDTH = 896;

// Common UI dimensions
export const HEADER_HEIGHT = 48;
export const DEFAULT_KEYBOARD_OFFSET = 60;
export const KEYBOARD_EXTRA_PADDING = 50;
export const DEFAULT_BOTTOM_PADDING = 20;

export * from './types';
export * from './components/ButtonV2';
export * as ButtonV1 from './components/Button';
export * from './components/Carousel';
export * from './components/ConfirmDialog';
export * from './components/Emoji/data';
export * from './components/Emoji/SizableEmoji';
export * from './components/FilePreview';
export * from './components/FloatingActionButton';
export * from './components/FormInput';
export * from './components/GestureMediaViewer';
export * from './components/GestureTrigger';
export * from './components/Icon';
export * from './components/IconButton';
export * from './components/Image';
export * from './components/Input';
export { default as KeyboardAvoidingView } from './components/KeyboardAvoidingView';
export * from './components/LoadingSpinner';
export * from './components/Modal';
export * from './components/Overlay';
export { default as Pressable } from './components/Pressable';
export * from './components/SectionList';
export * from './components/Sheet';
export * from './components/TamaguiProvider';
export * as TlonText from './components/TextV2';
export { Text, RawText } from './components/TextV2';
export type { FontStyle } from './components/TextV2';
export { mobileTypeStyles, desktopTypeStyles } from './components/TextV2/Text';
export { default as UrbitSigil, makeSigil } from './components/UrbitSigil';
export * from './components/View';
export * from './contexts/ActionSheetContext';
export * from './contexts/globalSearch';
export { useCopy } from './hooks/useCopy';
export { default as useIsWindowNarrow } from './hooks/useIsWindowNarrow';
export * from './components/Toast';
export * from './components/ZStack';
export * from './utils';
export * from './components/ErrorBoundary';
