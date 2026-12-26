import {
  Button,
  ContextMenu,
  Form,
  HStack,
  Host,
  Image,
  List,
  Menu,
  Picker,
  ProgressView,
  RNHostView,
  SecureField,
  Section,
  Spacer,
  Text,
  TextField,
  Toggle,
  VStack,
  ZStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityIdentifier,
  accessibilityLabel,
  accessibilityValue,
  autocorrectionDisabled,
  background,
  buttonStyle,
  deleteDisabled,
  disabled,
  environment,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listRowSeparatorTint,
  listSectionMargins,
  listSectionSpacing,
  onSubmit as submitAction,
  opacity,
  padding,
  pickerStyle,
  progressViewStyle,
  scrollContentBackground,
  shapes,
  submitLabel,
  tag,
  textInputAutocapitalization,
  tint,
  useScrollGeometryChange,
} from '@expo/ui/swift-ui/modifiers';

import { type ReactElement, useCallback, useEffect, useRef } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useFloatingHeaderHeight } from '../../../navigation/useFloatingHeaderHeight';
import { useScreenScrollProps } from '../useScreenScrollProps';
import {
  HostedSettingsRowLeading,
  getSettingsRowLeadingSize,
} from './SettingsRowLeading';
import { SwiftUIMenuItems } from './SwiftUIMenuItems';
import type {
  SettingsListProps,
  SettingsListScrollMark,
  SettingsRowModel,
} from './types';
import { useSyncedFieldText } from './useSyncedFieldText';
import {
  type SettingsListColors,
  useSettingsListColors,
} from './useSettingsListColors';

// SwiftUI leaves a section's worth of space (35 pt) above the first section,
// which reads as a gap under the navigation bar's small inline title.
const firstSectionModifiers = [
  listSectionMargins({ edges: 'top', length: 24 }),
];

// A compact list keeps its first heading as close to the bar as the gaps
// between its sections.
const compactFirstSectionModifiers = [
  listSectionMargins({ edges: 'top', length: 0 }),
];

// A screen's own content at the top sits right under the navigation bar.
const flushFirstSectionModifiers = [
  listSectionMargins({ edges: 'top', length: 0 }),
];

/** Settings drawn as a SwiftUI inset-grouped form, in Tlon's theme colors. */
export function SettingsList({
  sections,
  scrollMark,
  editing,
  compactSections,
  surface,
}: SettingsListProps) {
  const colors = useSettingsListColors(surface);
  const scrollMarkModifier = useScrollMark(scrollMark);
  // A sheet shares the parent route's navigation context. Its list must not
  // install or reset that screen's header appearance when it mounts or closes.
  useScreenScrollProps({ enabled: surface !== 'sheet' });

  return (
    <Host style={{ flex: 1 }} colorScheme={colors.colorScheme}>
      <Form
        // SwiftUI keeps a row's separator tint from when it was first drawn, so
        // a theme change would leave the old color; rebuild the form instead.
        key={colors.separator}
        modifiers={[
          ...(scrollMarkModifier ? [scrollMarkModifier] : []),
          ...(editing === undefined
            ? []
            : [environment('editMode', editing ? 'active' : 'inactive')]),
          ...(compactSections ? [listSectionSpacing('compact')] : []),
          scrollContentBackground('hidden'),
          background(colors.page),
        ]}
      >
        {sections.map((section, index) => (
          <Section
            key={section.key}
            // A section whose rows can be dragged goes without the top margin:
            // SwiftUI won't reorder rows in a section that sets one.
            modifiers={
              index !== 0 || section.onMove
                ? undefined
                : section.element
                  ? flushFirstSectionModifiers
                  : compactSections
                    ? compactFirstSectionModifiers
                    : firstSectionModifiers
            }
            header={
              section.element ? (
                <HostedSectionElement element={section.element} />
              ) : section.title && section.titleMenu?.length ? (
                <HStack>
                  <Text modifiers={[foregroundStyle(colors.secondaryText)]}>
                    {section.title}
                  </Text>
                  <Spacer />
                  <Menu
                    label={
                      <Image
                        systemName="ellipsis.circle"
                        size={17}
                        color={colors.accent}
                      />
                    }
                    modifiers={[accessibilityLabel(`${section.title} options`)]}
                  >
                    <SwiftUIMenuItems items={section.titleMenu} />
                  </Menu>
                </HStack>
              ) : section.title ? (
                <Text modifiers={[foregroundStyle(colors.secondaryText)]}>
                  {section.title}
                </Text>
              ) : undefined
            }
            footer={
              section.footer ? (
                <Text modifiers={footerModifiers(colors)}>
                  {section.footer}
                </Text>
              ) : undefined
            }
          >
            {section.onMove ? (
              <List.ForEach onMove={section.onMove}>
                {section.rows.map((row, rowIndex) => (
                  <SettingsRow
                    key={row.key}
                    row={row}
                    colors={colors}
                    reorderable
                    beforeHeading={Boolean(section.rows[rowIndex + 1]?.heading)}
                  />
                ))}
              </List.ForEach>
            ) : (
              section.rows.map((row) => (
                <SettingsRow key={row.key} row={row} colors={colors} />
              ))
            )}
          </Section>
        ))}
      </Form>
    </Host>
  );
}

/**
 * Tells a screen when the list crosses its scroll mark, in either direction.
 * Under a floating bar the list rests at minus the bar's height, so distance
 * is counted from there.
 */
function useScrollMark(mark?: SettingsListScrollMark) {
  const latest = useRef(mark);
  useEffect(() => {
    latest.current = mark;
  }, [mark]);
  const restOffset = -useFloatingHeaderHeight();
  const hasRested = useRef(false);
  const isPast = useRef(false);
  const onGeometry = useCallback(
    ({ contentOffsetY }: { contentOffsetY: number }) => {
      const current = latest.current;
      if (!current) {
        return;
      }
      // The list reports an offset of zero before the bar's inset is applied,
      // which would read as already scrolled.
      if (!hasRested.current) {
        if (contentOffsetY > restOffset + 1) {
          return;
        }
        hasRested.current = true;
      }
      const past = contentOffsetY - restOffset > current.offset;
      if (past !== isPast.current) {
        isPast.current = past;
        current.onCrossed(past);
      }
    },
    [restOffset]
  );
  return useScrollGeometryChange(mark ? onGeometry : undefined);
}

/**
 * A footer otherwise sits closer to the next section's heading than to its
 * own card, so it reads as that heading's caption. The extra space below it
 * matches the gap a section without a footer leaves.
 */
function footerModifiers(colors: SettingsListColors) {
  return [foregroundStyle(colors.secondaryText), padding({ bottom: 10 })];
}

/** The margin an inset-grouped form keeps on each side of its rows. */
const formSideMargin = 16;

// A section's header is the one part of the form that isn't clipped to a
// card, so negative side insets carry it out to the screen's edges. The
// content then decides its own margins and can scroll sideways edge to edge.
const hostedElementModifiers = [
  listRowInsets({
    top: 0,
    leading: -formSideMargin,
    bottom: 0,
    trailing: -formSideMargin,
  }),
];

/**
 * A section's own React Native content, hosted as the section's header. The
 * hosted view is given the screen's width, since SwiftUI takes its size from
 * it. Expo UI keeps the first layout of hosted text, so a new width (a
 * rotation) remounts the content rather than leaving text laid out for the
 * old one.
 */
function HostedSectionElement({ element }: { element: ReactElement }) {
  const { width } = useWindowDimensions();
  return (
    <VStack modifiers={hostedElementModifiers}>
      <RNHostView key={width} matchContents>
        <View style={{ width }}>{element}</View>
      </RNHostView>
    </VStack>
  );
}

function SettingsRow({
  row,
  colors,
  reorderable = false,
  beforeHeading = false,
}: {
  row: SettingsRowModel;
  colors: SettingsListColors;
  /** In a section whose rows can be dragged, which can't be deleted. */
  reorderable?: boolean;
  /** Ends a group of rows, so no separator runs under it to the heading. */
  beforeHeading?: boolean;
}) {
  const rowModifiers = [
    // Always the same modifiers, set either way, so a row that a move takes
    // to or from the end of its group isn't rebuilt, dropping its icon.
    ...(reorderable
      ? [
          deleteDisabled(true),
          listRowSeparator(beforeHeading ? 'hidden' : 'automatic', 'bottom'),
        ]
      : []),
    listRowBackground(colors.row),
    listRowSeparatorTint(colors.separator),
    disabled(Boolean(row.disabled)),
    // The rows set their own text colors, which SwiftUI won't dim for them.
    // Always present, so enabling a row doesn't rebuild it and drop the
    // React Native view hosted in its leading slot.
    opacity(row.disabled && !row.fullContrast ? 0.5 : 1),
    ...(row.testID ? [accessibilityIdentifier(row.testID)] : []),
  ];

  if (row.heading) {
    // Reads as the title of the rows below it: on the page, not the card.
    return (
      <Text
        modifiers={[
          // Draggable like the rows: SwiftUI won't drop a row just above
          // one that can't move, which would rule out an empty group or the
          // end of one.
          ...(reorderable ? [deleteDisabled(true)] : []),
          listRowBackground(colors.page),
          listRowSeparator('hidden'),
          listRowInsets({ top: 20, leading: 16, bottom: 6, trailing: 16 }),
          foregroundStyle(colors.secondaryText),
          accessibilityAddTraits(['isHeader']),
          ...(row.testID ? [accessibilityIdentifier(row.testID)] : []),
        ]}
      >
        {row.title}
      </Text>
    );
  }

  if (row.textField) {
    return <TextFieldRow row={row} modifiers={rowModifiers} colors={colors} />;
  }

  if (row.picker) {
    const picker = row.picker;
    return (
      <Picker
        label={
          row.subtitle ? (
            <VStack alignment="leading" spacing={2}>
              <Text modifiers={[foregroundStyle(colors.primaryText)]}>
                {row.title}
              </Text>
              <Text
                modifiers={[
                  font({ size: 13 }),
                  foregroundStyle(colors.secondaryText),
                ]}
              >
                {row.subtitle}
              </Text>
            </VStack>
          ) : (
            row.title
          )
        }
        selection={picker.value}
        onSelectionChange={(value) => picker.onChange(String(value))}
        modifiers={[
          ...rowModifiers,
          pickerStyle('menu'),
          // The chosen value reads like other rows' values, not like a link.
          tint(colors.secondaryText),
        ]}
      >
        {picker.options.map((option) => (
          <Text key={option.value} modifiers={[tag(option.value)]}>
            {option.title}
          </Text>
        ))}
      </Picker>
    );
  }

  if (row.toggle) {
    return (
      <Toggle
        isOn={row.toggle.value}
        onIsOnChange={row.toggle.onValueChange}
        modifiers={rowModifiers}
      >
        <RowLabel row={row} colors={colors} />
      </Toggle>
    );
  }

  if (row.destructive) {
    return (
      <Button role="destructive" onPress={row.onPress} modifiers={rowModifiers}>
        <Text
          modifiers={[
            foregroundStyle(colors.negative),
            frame({ maxWidth: Infinity, alignment: 'center' }),
          ]}
        >
          {row.title}
        </Text>
      </Button>
    );
  }

  if (row.action) {
    return (
      <Button onPress={row.onPress} modifiers={rowModifiers}>
        <Text modifiers={[foregroundStyle(colors.accent)]}>{row.title}</Text>
      </Button>
    );
  }

  // The Pending tag and the badge are only drawn, so they are spoken as part
  // of the value.
  const spokenValue = [
    row.value || row.subtitle,
    row.badge,
    row.pending ? 'Pending' : null,
  ]
    .filter(Boolean)
    .join(', ');
  const labelledRowModifiers = [
    ...rowModifiers,
    // One label and value, so text matching and VoiceOver read the title
    // alone rather than every text in the row run together.
    accessibilityLabel(row.title),
    ...(spokenValue ? [accessibilityValue(spokenValue)] : []),
    ...(row.selected ? [accessibilityAddTraits(['isSelected'])] : []),
  ];
  // A choice shows its checkmark instead of an accessory.
  const accessory = !row.onPress
    ? 'none'
    : row.selected !== undefined
      ? 'none'
      : (row.accessory ?? 'chevron');
  const content = (
    <HStack
      spacing={8}
      // A row with nothing to open is plain content, not a button. One with a
      // button of its own keeps their labels apart, or VoiceOver would read
      // the button by the row's title.
      modifiers={
        row.onPress || row.progress !== undefined
          ? undefined
          : row.trailingAction
            ? rowModifiers
            : labelledRowModifiers
      }
    >
      <RowLabel row={row} colors={colors} />
      <Spacer />
      {row.pending ? (
        <Pill
          text="Pending"
          textColor={colors.pending.text}
          backgroundColor={colors.pending.background}
        />
      ) : null}
      {row.value ? (
        <Text modifiers={[foregroundStyle(colors.secondaryText), lineLimit(1)]}>
          {row.value}
        </Text>
      ) : null}
      {row.badge ? (
        <Pill
          text={row.badge}
          textColor={colors.badge.text}
          backgroundColor={colors.badge.background}
        />
      ) : null}
      {row.selected ? (
        <Image systemName="checkmark" size={15} color={colors.accent} />
      ) : null}
      {row.trailingAction ? (
        <Button
          onPress={row.trailingAction.onPress}
          // Borderless, so only the button reacts and not the whole row.
          modifiers={[
            buttonStyle('borderless'),
            ...(row.trailingAction.testID
              ? [accessibilityIdentifier(row.trailingAction.testID)]
              : []),
          ]}
        >
          <Text
            modifiers={[
              foregroundStyle(
                row.trailingAction.destructive ? colors.negative : colors.accent
              ),
            ]}
          >
            {row.trailingAction.title}
          </Text>
        </Button>
      ) : null}
      {accessory === 'external' ? (
        <Image
          systemName="arrow.up.right"
          size={13}
          color={colors.tertiaryText}
        />
      ) : accessory === 'chevron' ? (
        <Image
          systemName="chevron.right"
          size={13}
          color={colors.tertiaryText}
        />
      ) : null}
    </HStack>
  );

  const rowContent =
    row.progress === undefined ? (
      content
    ) : (
      <VStack
        alignment="leading"
        spacing={12}
        modifiers={[
          ...(!row.onPress ? labelledRowModifiers : []),
          padding({ vertical: 8 }),
        ]}
      >
        {content}
        <VStack alignment="leading" spacing={6}>
          <ProgressView
            value={row.progress}
            modifiers={[
              progressViewStyle('linear'),
              tint(colors.accent),
              frame({ maxWidth: Infinity }),
            ]}
          />
          <Text
            modifiers={[
              font({ size: 12 }),
              foregroundStyle(colors.secondaryText),
            ]}
          >
            {`${Math.round(row.progress * 100)}% used`}
          </Text>
        </VStack>
      </VStack>
    );

  const body = row.onPress ? (
    <Button onPress={row.onPress} modifiers={labelledRowModifiers}>
      {rowContent}
    </Button>
  ) : (
    rowContent
  );

  if (!row.contextActions?.length) {
    return body;
  }

  return (
    <ContextMenu>
      <ContextMenu.Items>
        <SwiftUIMenuItems items={row.contextActions} />
      </ContextMenu.Items>
      <ContextMenu.Trigger>{body}</ContextMenu.Trigger>
    </ContextMenu>
  );
}

/** A row that is its own editable field, kept in step with the screen's value. */
function TextFieldRow({
  row,
  modifiers,
  colors,
}: {
  row: SettingsRowModel;
  colors: SettingsListColors;
  modifiers: ReturnType<typeof listRowBackground>[];
}) {
  const field = row.textField!;
  const text = useNativeState(field.value);
  const onChangeText = useSyncedFieldText(
    text,
    field.value,
    field.onChangeText
  );

  const fieldProps = {
    text,
    placeholder: field.placeholder,
    maxLength: field.maxLength,
    onTextChange: onChangeText,
    onFocusChange: field.onFocusChange,
    modifiers: [
      ...(field.search
        ? [submitLabel('search'), accessibilityAddTraits(['isSearchField'])]
        : modifiers),
      ...(field.lines ? [lineLimit(field.lines, { reservesSpace: true })] : []),
      accessibilityLabel(row.title),
      textInputAutocapitalization(
        field.capitalization === 'words' || field.capitalization === 'sentences'
          ? field.capitalization
          : 'never'
      ),
      autocorrectionDisabled(field.capitalization !== 'sentences'),
      ...(field.onSubmit
        ? [submitLabel('done'), submitAction(field.onSubmit)]
        : []),
    ],
  };
  if (field.search) {
    return (
      <HStack spacing={8} modifiers={modifiers}>
        <Image
          systemName="magnifyingglass"
          modifiers={[accessibilityHidden()]}
          size={16}
          color={colors.secondaryText}
        />
        <TextField {...fieldProps} />
        {field.value ? (
          <Button
            onPress={() => field.onChangeText('')}
            modifiers={[
              buttonStyle('borderless'),
              accessibilityLabel('Clear search'),
            ]}
          >
            <Image
              systemName="xmark.circle.fill"
              size={18}
              color={colors.tertiaryText}
            />
          </Button>
        ) : null}
      </HStack>
    );
  }
  return field.secure ? (
    <SecureField {...fieldProps} />
  ) : (
    <TextField {...fieldProps} axis={field.lines ? 'vertical' : undefined} />
  );
}

function RowLabel({
  row,
  colors,
}: {
  row: SettingsRowModel;
  colors: SettingsListColors;
}) {
  return (
    <HStack spacing={12}>
      {row.leading ? <RowLeading row={row} /> : null}
      <VStack alignment="leading" spacing={2}>
        <Text
          modifiers={[
            foregroundStyle(colors.primaryText),
            ...(row.prominent ? [font({ size: 19, weight: 'semibold' })] : []),
            labelLineLimit(row),
          ]}
        >
          {row.title}
        </Text>
        {row.subtitle ? (
          <Text
            modifiers={[
              font({ size: 13 }),
              foregroundStyle(colors.secondaryText),
              subtitleLineLimit(row),
            ]}
          >
            {row.subtitle}
          </Text>
        ) : null}
        {row.expanded === false ? (
          <Text modifiers={[foregroundStyle(colors.accent)]}>More</Text>
        ) : null}
      </VStack>
      {/* Other rows show it beside their value; a toggle has no value slot. */}
      {row.toggle && row.pending ? (
        <Pill
          text="Pending"
          textColor={colors.pending.text}
          backgroundColor={colors.pending.background}
        />
      ) : null}
    </HStack>
  );
}

/**
 * SwiftUI reserves the leading slot at a fixed size and the hosted view fills
 * it. `matchContents` would size the slot from the hosted view instead, but a
 * form row laid out before that view mounts gets a zero-width slot and keeps
 * it, which leaves the icon drawn over the title.
 */
function RowLeading({ row }: { row: SettingsRowModel }) {
  const size = getSettingsRowLeadingSize(row, true);
  return (
    <ZStack modifiers={[frame({ width: size, height: size })]}>
      <RNHostView>
        <HostedSettingsRowLeading row={row} />
      </RNHostView>
    </ZStack>
  );
}

/**
 * Long text wraps over a few lines, such as a feature flag's description or
 * the explanation under a notification level, and an expanded row shows all
 * of it. Beside a value it keeps to one line so the value keeps its room.
 */
function labelLineLimit(row: SettingsRowModel) {
  return row.expanded ? lineLimit() : lineLimit(row.value ? 1 : 3);
}

/** A subtitle beside a value gets a second line, so a short explanation isn't cut off mid-word. */
function subtitleLineLimit(row: SettingsRowModel) {
  return row.expanded ? lineLimit() : lineLimit(row.value ? 2 : 3);
}

function Pill({
  text,
  textColor,
  backgroundColor,
}: {
  text: string;
  textColor: string;
  backgroundColor: string;
}) {
  return (
    <Text
      modifiers={[
        font({ size: 12, weight: 'medium' }),
        foregroundStyle(textColor),
        padding({ horizontal: 8, vertical: 3 }),
        background(backgroundColor, shapes.capsule()),
      ]}
    >
      {text}
    </Text>
  );
}
