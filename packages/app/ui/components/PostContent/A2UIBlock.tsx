import { A2UI, type A2UIBlockData } from '@tloncorp/shared/logic';
import { Button, Icon, Pressable, Text } from '@tloncorp/ui';
import React, { ComponentProps } from 'react';
import { View, XStack, YStack } from 'tamagui';

import { A2UIEntityRow, getA2UIEntityIndent } from './A2UIEntityRow';
import { A2UIMenuRow } from './A2UIMenuRow';
import {
  A2UICardButton,
  A2UIChoiceIndicator,
  A2UIOptionCard,
  A2UIResultLine,
  A2UIStatusText,
  A2UI_CARD_PADDING,
  A2UI_CARD_PADDING_TOP,
  A2UI_CARD_RADIUS,
  A2UI_INNER_CARD,
  A2UI_OPTION_ROW_HEIGHT,
  A2UI_OPTION_ROW_PADDING,
  A2UI_TEXT_BREAKING,
  A2UI_TYPE,
} from './a2uiCardParts';
import { McpConnectControl } from './McpConnectControl';
import type { A2UICardNode } from './a2uiCardModel';
import { useContentContext } from './contentUtils';
import { useA2UICard } from './useA2UICard';
import {
  SmallChoiceSheet,
  type SmallChoiceProps,
  useSmallChoice,
} from './useSmallChoice';

/**
 * Accent pairs for Choice option icons: a soft tile behind the icon in its
 * saturated colour, matching the design's choice cards.
 */
export const CHOICE_ACCENT_COLORS: Record<
  NonNullable<A2UI.ChoiceOption['accent']>,
  {
    soft: ComponentProps<typeof View>['backgroundColor'];
    strong: ComponentProps<typeof Icon>['color'];
  }
> = {
  blue: { soft: '$blueSoft', strong: '$blue' },
  green: { soft: '$greenSoft', strong: '$green' },
  indigo: { soft: '$indigoSoft', strong: '$indigo' },
  neutral: { soft: '$secondaryBackground', strong: '$secondaryText' },
};

function SmallChoiceRow({
  accessibilityRole,
  accessibilityValue,
  disabled,
  indicator = 'circle',
  isLast,
  isSelected,
  label,
  onPress,
  testID,
}: {
  accessibilityRole?: ComponentProps<typeof A2UIMenuRow>['accessibilityRole'];
  accessibilityValue?: ComponentProps<typeof A2UIMenuRow>['accessibilityValue'];
  disabled: boolean;
  /** A circle when one answer is allowed, a square when several are. */
  indicator?: 'circle' | 'square';
  isLast: boolean;
  isSelected: boolean;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  // Tamagui's compiler can drop inline ternaries on token-valued props.
  const fill = isSelected ? '$secondaryBackground' : '$background';
  return (
    <A2UIMenuRow
      testID={testID}
      accessibilityLabel={label}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled, selected: isSelected }}
      accessibilityValue={accessibilityValue}
      disabled={disabled}
      onPress={onPress}
      dividerAfter={!isLast}
      dimmed={disabled && !isSelected}
      backgroundColor={fill}
      label={label}
      labelCanWrap
      labelWeight={isSelected ? '500' : undefined}
      minHeight={A2UI_OPTION_ROW_HEIGHT}
      paddingVertical={8}
      leading={<A2UIChoiceIndicator selected={isSelected} shape={indicator} />}
    />
  );
}

/** A compact questionnaire for selecting one or several short answers. */
function SmallChoiceControl(props: SmallChoiceProps) {
  const choice = useSmallChoice(props);
  const {
    component,
    isSingleSelect,
    disabled,
    submitDisabled,
    isOptionSelected,
    hasCustomRow,
    displayedCustomTopics,
    displayedCustomTopicSummary,
    customChoiceLabel,
    toggle,
    handleSubmit,
    openCustomInput,
  } = choice;
  const card = (
    <A2UIOptionCard
      footer={
        <A2UICardButton
          testID="A2UISmallChoiceSubmit"
          tone="primary"
          label={component.submitLabel}
          disabled={submitDisabled}
          onPress={handleSubmit}
        />
      }
    >
      <YStack width="100%">
        {component.options.map((option, index) => {
          const isSelected = isOptionSelected(option);
          return (
            <SmallChoiceRow
              key={option.id}
              indicator={isSingleSelect ? 'circle' : 'square'}
              testID={`A2UISmallChoice-${option.id}`}
              label={option.label}
              accessibilityRole={isSingleSelect ? 'radio' : 'checkbox'}
              accessibilityValue={{
                text: isSelected ? 'Selected' : 'Not selected',
              }}
              isSelected={isSelected}
              // The custom row sits below the last option when there is one.
              isLast={!hasCustomRow && index === component.options.length - 1}
              disabled={disabled}
              onPress={() => toggle(option.id)}
            />
          );
        })}
        {hasCustomRow ? (
          <A2UIMenuRow
            testID="A2UISmallChoiceCustom"
            accessibilityLabel={
              displayedCustomTopics.length
                ? `Edit custom topics: ${displayedCustomTopicSummary}`
                : `Add ${customChoiceLabel}`
            }
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={openCustomInput}
            dimmed={disabled && !displayedCustomTopics.length}
            backgroundColor={
              displayedCustomTopics.length ? '$secondaryBackground' : undefined
            }
            label={
              displayedCustomTopics.length
                ? displayedCustomTopicSummary
                : customChoiceLabel
            }
            labelCanWrap
            labelColor={
              displayedCustomTopics.length ? '$primaryText' : '$secondaryText'
            }
            labelWeight={displayedCustomTopics.length ? '500' : undefined}
            minHeight={A2UI_OPTION_ROW_HEIGHT}
            paddingVertical={8}
            leading={
              displayedCustomTopics.length ? (
                <A2UIChoiceIndicator
                  selected
                  shape={isSingleSelect ? 'circle' : 'square'}
                />
              ) : (
                <View
                  width={20}
                  height={20}
                  alignItems="center"
                  justifyContent="center"
                  flexShrink={0}
                >
                  <Icon
                    type="Add"
                    color="$secondaryText"
                    customSize={[16, 16]}
                  />
                </View>
              )
            }
          />
        ) : null}
      </YStack>
    </A2UIOptionCard>
  );

  return (
    <>
      {card}
      <SmallChoiceSheet choice={choice} />
    </>
  );
}

export function A2UIBlock({
  block,
  ...props
}: { block: A2UIBlockData } & ComponentProps<typeof YStack>) {
  const card = useA2UICard(block, useContentContext());
  if (!card.node) {
    return null;
  }
  return (
    <YStack gap="$s" maxWidth={560} {...props}>
      <A2UICardNodeView node={card.node} card={card} />
      {card.autoProvisionRetry ? (
        <YStack gap="$s" marginTop="$m">
          <Text size="$body" color="$secondaryText">
            Setup couldn’t start. You can try again.
          </Text>
          <Button.Frame
            size="medium"
            fill="outline"
            intent="secondary"
            alignSelf="flex-start"
            accessibilityRole="button"
            accessibilityLabel="Retry setup"
            testID="A2UIAutoProvisionRetry"
            disabled={card.autoProvisionRetry.pending}
            onPress={card.retryAutoProvision}
          >
            <Button.Text size="medium">Retry setup</Button.Text>
          </Button.Frame>
        </YStack>
      ) : null}
    </YStack>
  );
}

type A2UICard = ReturnType<typeof useA2UICard>;

/** Draws one node of a card's description. */
function A2UICardNodeView({
  node,
  card,
}: {
  node: A2UICardNode;
  card: A2UICard;
}): React.ReactElement | null {
  const draw = (child: A2UICardNode) => (
    <A2UICardNodeView key={child.key} node={child} card={card} />
  );
  switch (node.kind) {
    case 'entity':
      return (
        <A2UIEntityRow
          compact={node.compact}
          detail={node.detail}
          entity={node.entity}
          fallbackText={node.fallbackText}
          marginTop={node.marginTop}
        />
      );
    case 'listItem':
      return (
        <View
          marginTop={node.marginTop}
          marginHorizontal={-node.inset}
          borderTopWidth={node.first ? 1 : 0}
          borderTopColor="$border"
        >
          <A2UIMenuRow
            accessibilityLabel={[node.text, node.detail]
              .filter(Boolean)
              .join(', ')}
            accessibilityRole="text"
            dividerAfter
            label={node.text}
            labelCanWrap
            leading={
              <View
                width={36}
                height={36}
                borderRadius={10}
                backgroundColor="$secondaryBackground"
                alignItems="center"
                justifyContent="center"
                flexShrink={0}
              >
                <Icon
                  type={node.icon}
                  color="$primaryText"
                  customSize={[18, 18]}
                />
              </View>
            }
            paddingHorizontal={node.inset}
            paddingVertical={12}
            subtitle={node.detail}
          />
        </View>
      );
    case 'kicker':
      return (
        <XStack
          alignItems="center"
          gap={6}
          flex={node.flex}
          marginTop={node.marginTop}
        >
          {node.icon ? (
            <Icon
              type={node.icon}
              color="$secondaryText"
              customSize={[14, 14]}
            />
          ) : null}
          <Text
            size="$label/m"
            {...A2UI_TYPE.kicker}
            color="$secondaryText"
            trimmed={false}
            flex={node.status ? 1 : undefined}
            {...A2UI_TEXT_BREAKING}
          >
            {node.text}
          </Text>
          {node.status ? (
            <A2UIStatusText label={node.status.label} tone={node.status.tone} />
          ) : null}
        </XStack>
      );
    case 'status':
      return <A2UIStatusText label={node.label} tone={node.tone} />;
    case 'text':
      return (
        <Text
          size={node.size}
          {...node.textStyle}
          color={node.color}
          trimmed={false}
          textAlign={node.textAlign}
          flex={node.flex}
          marginTop={node.marginTop}
          marginLeft={
            node.alignUnderEntity
              ? getA2UIEntityIndent(node.compactEntity)
              : undefined
          }
          {...A2UI_TEXT_BREAKING}
        >
          {node.text}
        </Text>
      );
    case 'result':
      return (
        <A2UIResultLine
          label={node.label}
          marginTop={node.marginTop}
          tone={node.tone}
        />
      );
    case 'row':
      return (
        <XStack
          gap={node.gap}
          marginTop={node.marginTop}
          marginLeft={
            node.alignUnderEntity
              ? getA2UIEntityIndent(node.compactEntity)
              : undefined
          }
          // A footer line runs edge to edge across its inner card.
          {...(node.footerLine
            ? {
                marginHorizontal: -A2UI_INNER_CARD.paddingX,
                paddingTop: 10,
                paddingHorizontal: A2UI_INNER_CARD.paddingX,
                borderTopWidth: 1,
                borderTopColor: '$border',
              }
            : null)}
          alignItems={node.alignItems}
          justifyContent={node.justifyContent}
          flexWrap={node.wrap ? 'wrap' : 'nowrap'}
          width={node.fullWidth ? '100%' : undefined}
          flex={node.flex}
        >
          {node.children.map(draw)}
        </XStack>
      );
    case 'column':
      return (
        <YStack
          alignItems={node.alignItems}
          justifyContent={node.justifyContent}
          flex={node.flex}
          marginTop={node.marginTop}
        >
          {node.children.map(draw)}
        </YStack>
      );
    case 'card':
      // One white surface with a hairline edge. A nested card is the
      // bordered inner card holding what a request is about.
      return (
        <YStack
          borderWidth={1}
          borderColor="$border"
          borderRadius={node.nested ? A2UI_INNER_CARD.radius : A2UI_CARD_RADIUS}
          backgroundColor="$background"
          paddingHorizontal={
            node.nested ? A2UI_INNER_CARD.paddingX : A2UI_CARD_PADDING
          }
          paddingTop={
            node.nested ? A2UI_INNER_CARD.paddingY : A2UI_CARD_PADDING_TOP
          }
          paddingBottom={
            node.nested ? A2UI_INNER_CARD.paddingY : A2UI_CARD_PADDING
          }
          marginTop={node.marginTop}
          flex={node.flex}
          width="100%"
          alignSelf="stretch"
          overflow="hidden"
        >
          {node.child ? draw(node.child) : null}
        </YStack>
      );
    case 'divider':
      return (
        <View
          height={1}
          backgroundColor="$border"
          marginTop={node.marginTop}
          width="100%"
          flex={node.flex}
        />
      );
    case 'link': {
      const linkColor = node.destructive
        ? '$negativeActionText'
        : '$primaryText';
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={node.label}
          accessibilityState={{ disabled: node.disabled }}
          testID={`A2UIButton-${node.id}`}
          disabled={node.disabled}
          marginTop={node.marginTop}
          // The link is one 18 px line; the touch area is a full 44.
          hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }}
          onPress={node.disabled ? undefined : () => card.pressButton(node.id)}
        >
          <XStack alignItems="center" gap={4} opacity={node.disabled ? 0.5 : 1}>
            <Text
              size="$label/m"
              {...A2UI_TYPE.noteStrong}
              color={linkColor}
              trimmed={false}
            >
              {node.label}
            </Text>
            {node.chevron ? (
              <Icon
                type="ChevronRight"
                color={linkColor}
                customSize={[12, 12]}
              />
            ) : null}
          </XStack>
        </Pressable>
      );
    }
    case 'button':
      return (
        <Button.Frame
          size="medium"
          fill={node.treatment.fill}
          intent={node.treatment.intent}
          {...(node.treatment.surface
            ? {
                backgroundColor: node.treatment.surface,
                borderColor: node.treatment.surface,
              }
            : null)}
          alignSelf={node.alignSelf}
          marginTop={node.marginTop}
          // Buttons inside an inner card, such as one pending request's
          // answers, are a size smaller.
          height={node.inInnerCard ? 36 : 44}
          borderRadius={node.inInnerCard ? 10 : 12}
          paddingHorizontal={node.fillsRow ? 8 : 16}
          {...(node.fillsRow && node.pairRow
            ? // Two to a line: 40% each plus the gap leaves no room for a third.
              { flexGrow: 1, flexShrink: 0, flexBasis: '40%' }
            : { flex: node.fillsRow ? 1 : node.flex })}
          opacity={node.consumed ? 0.5 : 1}
          pointerEvents={node.consumed ? 'none' : 'auto'}
          accessibilityElementsHidden={false}
          importantForAccessibility="auto"
          disabled={node.disabled}
          dimmed={node.disabled}
          accessibilityRole="button"
          accessibilityLabel={node.label}
          testID={`A2UIButton-${node.id}`}
          onPress={node.disabled ? undefined : () => card.pressButton(node.id)}
        >
          <Button.Text
            size="medium"
            {...A2UI_TYPE.labelStrong}
            numberOfLines={node.fillsRow ? 1 : undefined}
            {...(node.destructive ? { color: '$negativeActionText' } : null)}
          >
            {node.label}
          </Button.Text>
        </Button.Frame>
      );
    case 'choice': {
      const choices = node.options.map((option) => {
        const accent = CHOICE_ACCENT_COLORS[option.accent];
        const press = () => card.pressChoice(node.id, option.id);
        if (node.compact) {
          return (
            <SmallChoiceRow
              key={option.id}
              testID={`A2UIChoice-${option.id}`}
              label={option.label}
              isSelected={option.selected}
              isLast={option.last}
              disabled={option.disabled}
              onPress={press}
            />
          );
        }
        // Several options are rows in one card; a single option is a
        // card of its own.
        return (
          <Pressable
            key={option.id}
            testID={`A2UIChoice-${option.id}`}
            accessibilityLabel={option.label}
            accessibilityState={{
              disabled: option.disabled,
              selected: option.selected,
            }}
            disabled={option.disabled}
            onPress={option.disabled ? undefined : press}
          >
            <XStack
              minHeight={A2UI_OPTION_ROW_HEIGHT}
              borderWidth={node.grouped ? 0 : option.accentedCard ? 2 : 1}
              borderBottomWidth={
                node.grouped ? (option.last ? 0 : 1) : undefined
              }
              borderColor={option.accentedCard ? accent.strong : '$border'}
              borderBottomColor="$border"
              borderRadius={node.grouped ? 0 : A2UI_CARD_RADIUS}
              backgroundColor="$background"
              paddingVertical={12}
              paddingHorizontal={A2UI_OPTION_ROW_PADDING}
              gap={12}
              alignItems="center"
              opacity={option.disabled && !option.selected ? 0.5 : 1}
            >
              {option.icon ? (
                <View
                  width={32}
                  height={32}
                  borderRadius={9}
                  backgroundColor={accent.soft}
                  alignItems="center"
                  justifyContent="center"
                  flexShrink={0}
                >
                  <Icon
                    type={option.icon}
                    color={accent.strong}
                    customSize={[18, 18]}
                  />
                </View>
              ) : null}
              <YStack flex={1} minWidth={0}>
                <Text
                  size="$label/l"
                  {...A2UI_TYPE.labelStrong}
                  trimmed={false}
                  {...A2UI_TEXT_BREAKING}
                >
                  {option.label}
                </Text>
                {option.description ? (
                  <Text
                    size="$label/m"
                    {...A2UI_TYPE.note}
                    color="$secondaryText"
                    trimmed={false}
                    {...A2UI_TEXT_BREAKING}
                  >
                    {option.description}
                  </Text>
                ) : null}
              </YStack>
              {option.selected ? (
                <Icon
                  type="Checkmark"
                  color="$primaryText"
                  customSize={[16, 16]}
                />
              ) : null}
            </XStack>
          </Pressable>
        );
      });
      return (
        <YStack width="100%" marginTop={node.marginTop}>
          {node.grouped ? <A2UIOptionCard>{choices}</A2UIOptionCard> : choices}
        </YStack>
      );
    }
    case 'smallChoice':
      return (
        <YStack width="100%" marginTop={node.marginTop}>
          <SmallChoiceControl
            component={node.component}
            canSend={node.canSend}
            consumedSelection={node.consumedSelection}
            onSubmit={card.submitSmallChoice}
            sourcePostId={card.sourcePostId}
            surfaceId={card.surfaceId}
          />
        </YStack>
      );
    case 'mcpConnect':
      return (
        <YStack width="100%" marginTop={node.marginTop}>
          <McpConnectControl
            component={node.component}
            selectionsPending={card.selectionsPending}
            surfaceId={card.surfaceId}
            configuredProviderIds={node.configuredProviderIds}
            completionConsumed={node.completionConsumed}
            completionSelection={node.completionSelection}
            onConfigure={node.canConfigure ? card.onA2UIAction : undefined}
            onComplete={node.canComplete ? card.onA2UIAction : undefined}
            onNavigate={card.onA2UIAction}
          />
        </YStack>
      );
  }
}
