import type { PostBlobDataEntryA2UISelection } from '@tloncorp/api';
import { A2UI } from '@tloncorp/shared/logic';

import { resolveAgentProvisionButtonLabel } from '../ChatMessage/agentProvision';
import {
  A2UI_CARD_PADDING,
  A2UI_INNER_CARD,
  A2UI_SPACE,
  A2UI_TYPE,
  type A2UIResultTone,
  getA2UICardButtonStyle,
} from './a2uiCardParts';
import type { ContentContextProps } from './contentUtils';

/**
 * A bot card (A2UIBlock) described rather than drawn: every layout decision
 * the card makes, and the state of each control, resolved from its component
 * tree. React draws it in A2UIBlock and the native message list draws it in
 * Swift, so both follow one set of rules.
 */
export type A2UICardNode =
  | {
      kind: 'entity';
      key: string;
      entity: A2UI.TextEntity;
      fallbackText: string;
      compact?: boolean;
      detail?: string;
      marginTop?: number;
    }
  /** Plain text with an icon: a list item running edge to edge in its card. */
  | {
      kind: 'listItem';
      key: string;
      text: string;
      icon: A2UI.TextIcon;
      detail?: string;
      /** The card's side padding it runs out into; 0 outside a card. */
      inset: number;
      first: boolean;
      marginTop?: number;
    }
  | {
      kind: 'kicker';
      key: string;
      text: string;
      icon?: A2UI.TextIcon;
      status?: { label: string; tone?: A2UIResultTone };
      flex?: number;
      marginTop?: number;
    }
  | { kind: 'status'; key: string; label: string; tone?: A2UIResultTone }
  | {
      kind: 'text';
      key: string;
      text: string;
      size: '$title/l' | '$label/l';
      textStyle?: (typeof A2UI_TYPE)[keyof typeof A2UI_TYPE];
      color: '$primaryText' | '$secondaryText';
      textAlign?: 'center';
      flex?: number;
      marginTop?: number;
      alignUnderEntity?: boolean;
      compactEntity?: boolean;
    }
  | {
      kind: 'result';
      key: string;
      label: string;
      tone: A2UIResultTone;
      marginTop?: number;
    }
  | {
      kind: 'row';
      key: string;
      gap: number;
      marginTop?: number;
      alignUnderEntity?: boolean;
      compactEntity?: boolean;
      /** The last row of an inner card, under a hairline, edge to edge. */
      footerLine?: boolean;
      alignItems: ReturnType<typeof getAlignItems>;
      justifyContent: ReturnType<typeof getJustifyContent>;
      wrap: boolean;
      fullWidth: boolean;
      flex?: number;
      children: A2UICardNode[];
    }
  | {
      kind: 'column';
      key: string;
      alignItems: ReturnType<typeof getAlignItems>;
      justifyContent: ReturnType<typeof getJustifyContent>;
      flex?: number;
      marginTop?: number;
      children: A2UICardNode[];
    }
  | {
      kind: 'card';
      key: string;
      nested: boolean;
      marginTop?: number;
      flex?: number;
      child: A2UICardNode | null;
    }
  | { kind: 'divider'; key: string; marginTop?: number; flex?: number }
  /** A borderless button on its own: a quiet link. */
  | {
      kind: 'link';
      key: string;
      id: string;
      label: string;
      disabled: boolean;
      destructive: boolean;
      chevron: boolean;
      marginTop?: number;
    }
  | {
      kind: 'button';
      key: string;
      id: string;
      label: string;
      treatment: ReturnType<typeof getA2UICardButtonStyle>;
      disabled: boolean;
      consumed: boolean;
      destructive: boolean;
      fillsRow: boolean;
      pairRow: boolean;
      alignSelf: 'stretch' | 'center' | 'flex-start';
      inInnerCard: boolean;
      flex?: number;
      marginTop?: number;
    }
  | {
      kind: 'choice';
      key: string;
      id: string;
      grouped: boolean;
      /** Several options with only labels: small rows with a mark. */
      compact: boolean;
      marginTop: number;
      options: {
        id: string;
        label: string;
        description?: string;
        icon?: A2UI.ChoiceIcon;
        accent: NonNullable<A2UI.ChoiceOption['accent']>;
        /** An accented option without an icon carries the accent itself. */
        accentedCard: boolean;
        selected: boolean;
        disabled: boolean;
        last: boolean;
      }[];
    }
  | {
      kind: 'smallChoice';
      key: string;
      component: A2UI.SmallChoice;
      canSend: boolean;
      consumedSelection?: PostBlobDataEntryA2UISelection;
      marginTop: number;
    }
  | {
      kind: 'mcpConnect';
      key: string;
      component: A2UI.McpConnect;
      configuredProviderIds?: string[];
      completionConsumed: boolean;
      completionSelection?: PostBlobDataEntryA2UISelection;
      canConfigure: boolean;
      canComplete: boolean;
      marginTop: number;
    };

/** What the resolver reads: the card's components and its controls' state. */
export type A2UICardState = Pick<
  ContentContextProps,
  | 'a2uiSourcePostId'
  | 'areA2UISelectionsPending'
  | 'canSendA2UIResponse'
  | 'canUseAgentProviderControls'
  | 'consumedA2UIMessageText'
  | 'getConfiguredAgentProviderIds'
  | 'getConsumedA2UISelection'
  | 'isA2UIActionAvailable'
  | 'isA2UIActionConsumed'
  | 'provisionedAgentTopics'
> & {
  components: Map<string, A2UI.Component>;
  surfaceId: string;
  /** Whether actions can be sent at all (onA2UIAction is set). */
  canAct: boolean;
  pendingButtonIds: string[];
  locallyConsumedChoices: Record<string, string>;
  isButtonUsed: (component: A2UI.Button) => boolean;
};

/** A used button's result, shown in place of its card's button row. */
type CardAnswer = {
  buttonId: string;
  resultLabel?: string;
  statusLabel?: string;
  tone: A2UIResultTone;
};

/** What a card's own components (not those of cards inside it) carry. */
type CardScope = {
  answer?: CardAnswer;
  hasStatusText: boolean;
};

type ResolveOptions = {
  /** Text right after a person or group row lines up under the name. */
  alignUnderEntity?: boolean;
  cardDepth?: number;
  cardScope?: CardScope;
  /** A request that holds its own answers draws its person row smaller. */
  compactEntity?: boolean;
  /** A caption joined to a person or group row's handle line. */
  entityDetail?: string;
  /** The last row of an inner card: a footer line under a hairline. */
  footerLine?: boolean;
  /** A list item's subtitle, from the caption after it. */
  listItemDetail?: string;
  /** The first item of a list, which draws the hairline above the list. */
  listItemFirst?: boolean;
  /** Space above this component, from its column's rhythm. */
  spacingTop?: number;
  /** A button sharing a row of buttons takes an equal width. */
  fillRow?: boolean;
  /** A row of more buttons than fit on one line wraps them two to a line. */
  pairRow?: boolean;
  parentAlign?: A2UI.Container['align'];
  /**
   * How a row lays its children out along the line. In a row, `align` is
   * vertical, so text takes its own alignment from this instead.
   */
  rowJustify?: A2UI.Container['justify'];
  standaloneControlTopMargin?: boolean;
};

// Cardless choice controls sit alongside ordinary chat text inside the same
// A2UI post. Keep that outer rhythm identical around cards and pill groups.
export const CHOICE_CONTROL_OUTER_MARGIN = 15;
/** The most equal-width buttons a card's button row holds on one line. */
const MAX_BUTTONS_PER_LINE = 3;

export function isConsumableA2UIAction(action: A2UI.ButtonAction) {
  return (
    action.event.name === A2UI.action.sendMessage ||
    action.event.name === A2UI.action.requestCreditIncrease ||
    action.event.name === A2UI.action.provisionAgent
  );
}

/**
 * The durable record an owner-response action leaves on the post it creates.
 * Undefined for actions without a chat response; those use their own state.
 */
export function buildActionSelection(
  sourcePostId: string | undefined,
  surfaceId: string,
  componentId: string,
  action: A2UI.ButtonAction,
  optionId?: string
): PostBlobDataEntryA2UISelection | undefined {
  if (action.event.name === A2UI.action.sendMessage) {
    const text = action.event.context.text.trim();
    if (!text) {
      return undefined;
    }
    return {
      type: 'tlon-a2ui-selection',
      version: 1,
      sourcePostId,
      surfaceId,
      componentId,
      optionId,
      values: [text],
    };
  }
  if (action.event.name === A2UI.action.provisionAgent) {
    return {
      type: 'tlon-a2ui-selection',
      version: 1,
      sourcePostId,
      surfaceId,
      componentId,
      optionId,
      values: action.event.context.topics,
    };
  }
  return undefined;
}

/** Describes the card rooted at `rootId`, as A2UIBlock lays it out. */
export function resolveA2UICard(
  rootId: string,
  state: A2UICardState
): A2UICardNode | null {
  const {
    a2uiSourcePostId,
    areA2UISelectionsPending,
    canAct,
    canSendA2UIResponse,
    canUseAgentProviderControls,
    components,
    consumedA2UIMessageText,
    getConfiguredAgentProviderIds,
    getConsumedA2UISelection,
    isA2UIActionAvailable,
    isA2UIActionConsumed,
    isButtonUsed,
    locallyConsumedChoices,
    pendingButtonIds,
    provisionedAgentTopics,
    surfaceId,
  } = state;

  const resolve = (
    id: string,
    options: ResolveOptions = {}
  ): A2UICardNode | null => {
    const component = components.get(id);
    if (!component) {
      return null;
    }
    const children = (
      ids: string[],
      each: (id: string, index: number) => ResolveOptions
    ) =>
      ids
        .map((child, index) => resolve(child, each(child, index)))
        .filter((node): node is A2UICardNode => node !== null);

    switch (component.component) {
      case 'Text': {
        const hints = A2UI.getTextHints(component);
        const answer = options.cardScope?.answer;
        if (hints.entity) {
          return {
            kind: 'entity',
            key: component.id,
            compact: options.compactEntity,
            detail: options.entityDetail,
            entity: hints.entity,
            fallbackText: component.text,
            marginTop: options.spacingTop,
          };
        }
        if (hints.icon && !hints.role) {
          // Runs edge to edge across its card, like the card's option rows.
          const inset =
            (options.cardDepth ?? 0) >= 2
              ? A2UI_INNER_CARD.paddingX
              : A2UI_CARD_PADDING;
          return {
            kind: 'listItem',
            key: component.id,
            text: component.text,
            icon: hints.icon,
            detail: options.listItemDetail,
            inset: options.cardDepth ? inset : 0,
            first: Boolean(options.listItemFirst),
            marginTop: options.spacingTop,
          };
        }
        if (hints.role === 'kicker') {
          // A card with no status of its own shows its answer's status here.
          const status =
            answer?.statusLabel && !options.cardScope?.hasStatusText
              ? answer
              : undefined;
          return {
            kind: 'kicker',
            key: component.id,
            text: component.text,
            icon: hints.icon,
            status: status?.statusLabel
              ? { label: status.statusLabel, tone: status.tone }
              : undefined,
            flex: getComponentFlex(component),
            marginTop: options.spacingTop,
          };
        }
        if (hints.role === 'status') {
          return {
            kind: 'status',
            key: component.id,
            label: answer?.statusLabel ?? component.text,
            tone: answer?.statusLabel ? answer.tone : undefined,
          };
        }
        return {
          kind: 'text',
          key: component.id,
          text: component.text,
          size: component.variant === 'h1' ? '$title/l' : '$label/l',
          textStyle: getTextStyle(component),
          color: getTextColor(component),
          textAlign: getTextAlign(options),
          flex: getComponentFlex(component),
          marginTop: options.spacingTop,
          alignUnderEntity: options.alignUnderEntity,
          compactEntity: options.compactEntity,
        };
      }
      case 'Row': {
        // A row made only of buttons is a footer. The buttons share the
        // width equally, with the primary one last.
        const buttonFooter =
          component.children.length > 1 &&
          component.children.every(
            (child) => components.get(child)?.component === 'Button'
          );
        // Past three, equal-width buttons get too narrow for their labels
        // (the pending-approvals card sends four), so they pair up.
        const pairButtons =
          buttonFooter && component.children.length > MAX_BUTTONS_PER_LINE;
        const ordered = buttonFooter
          ? [...component.children].sort((a, b) => {
              const aButton = components.get(a);
              const bButton = components.get(b);
              const aPrimary =
                aButton?.component === 'Button' && isPrimaryButton(aButton);
              const bPrimary =
                bButton?.component === 'Button' && isPrimaryButton(bButton);
              return Number(aPrimary) - Number(bPrimary);
            })
          : component.children;
        const answer = options.cardScope?.answer;
        if (
          buttonFooter &&
          answer?.resultLabel &&
          component.children.includes(answer.buttonId)
        ) {
          return {
            kind: 'result',
            key: component.id,
            label: answer.resultLabel,
            marginTop: options.spacingTop,
            tone: answer.tone,
          };
        }
        return {
          kind: 'row',
          key: component.id,
          gap: buttonFooter ? 8 : getComponentGap(component, components),
          marginTop:
            options.spacingTop ??
            (hasButtonChild(component, components) ? 16 : undefined),
          alignUnderEntity: options.alignUnderEntity,
          compactEntity: options.compactEntity,
          footerLine: options.footerLine,
          alignItems: getAlignItems(component.align),
          justifyContent: getJustifyContent(component.justify),
          wrap: !(buttonFooter && !pairButtons),
          // An offset row stretches to what is left rather than overflowing.
          fullWidth: !(options.footerLine || options.alignUnderEntity),
          flex: getComponentFlex(component),
          children: children(ordered, (child, index) => ({
            cardDepth: options.cardDepth,
            cardScope: options.cardScope,
            fillRow: buttonFooter,
            pairRow: pairButtons,
            parentAlign: component.align,
            rowJustify: component.justify ?? 'start',
            standaloneControlTopMargin:
              !options.cardDepth &&
              index > 0 &&
              components.get(ordered[index - 1])?.component === 'Text' &&
              components.get(child)?.component === 'Button',
          })),
        };
      }
      case 'Column': {
        // Spacing comes from each child's place in the design's rhythm,
        // not one gap for the whole column.
        const inInnerCard = (options.cardDepth ?? 0) >= 2;
        const { details, joined } = getEntityDetails(
          component.children,
          components
        );
        const items = getListItemDetails(component.children, components);
        const shown = component.children.filter(
          (child) => !joined.has(child) && !items.joined.has(child)
        );
        const lastChild = components.get(shown[shown.length - 1]);
        const hasFooterLine =
          inInnerCard &&
          lastChild?.component === 'Row' &&
          !isButtonRow(lastChild, components);
        const compactEntity =
          inInnerCard &&
          shown.some((child) => isButtonRow(components.get(child), components));
        return {
          kind: 'column',
          key: component.id,
          alignItems: getAlignItems(component.align, 'stretch'),
          justifyContent: getJustifyContent(component.justify),
          flex: getComponentFlex(component),
          marginTop: options.spacingTop,
          children: children(shown, (child, index) => ({
            alignUnderEntity: followsEntityRow(
              component.children,
              component.children.indexOf(child),
              components
            ),
            cardDepth: options.cardDepth,
            cardScope: options.cardScope,
            compactEntity,
            entityDetail: details.get(child),
            footerLine: hasFooterLine && index === shown.length - 1,
            listItemDetail: items.details.get(child),
            listItemFirst:
              isListItem(components.get(child)) &&
              !isListItem(components.get(shown[index - 1])),
            parentAlign: component.align,
            spacingTop: getStackSpacing(
              index > 0 ? components.get(shown[index - 1]) : undefined,
              components.get(child),
              components,
              inInnerCard
            ),
          })),
        };
      }
      case 'Card':
        return {
          kind: 'card',
          key: component.id,
          nested: Boolean(options.cardDepth),
          marginTop: options.spacingTop,
          flex: getComponentFlex(component),
          child: resolve(component.child, {
            cardDepth: (options.cardDepth ?? 0) + 1,
            cardScope: collectCardScope(
              component.child,
              components,
              isButtonUsed
            ),
          }),
        };
      case 'Divider':
        return {
          kind: 'divider',
          key: component.id,
          marginTop: options.spacingTop,
          flex: getComponentFlex(component),
        };
      case 'Button': {
        const actionCanBeConsumed = isConsumableA2UIAction(component.action);
        const consumptionPending =
          actionCanBeConsumed && Boolean(areA2UISelectionsPending);
        const actionConsumed = isButtonUsed(component);
        const destructive =
          A2UI.getButtonHints(component).tone === 'destructive';
        const pending = pendingButtonIds.includes(component.id);
        const disabled =
          pending ||
          actionConsumed ||
          consumptionPending ||
          Boolean(component.disabled) ||
          !canAct ||
          isA2UIActionAvailable?.(component.action) === false;
        const label =
          actionConsumed && component.consumedLabel
            ? component.consumedLabel
            : getComponentText(components.get(component.child), components);
        const visibleLabel =
          component.action.event.name === A2UI.action.provisionAgent
            ? resolveAgentProvisionButtonLabel(label, pending, actionConsumed)
            : label;
        if (component.variant === 'borderless' && !options.fillRow) {
          // On its own, a borderless button is a quiet link, such as
          // "View message" on a request's footer line.
          return {
            kind: 'link',
            key: component.id,
            id: component.id,
            label: visibleLabel,
            disabled,
            destructive,
            chevron: component.action.event.name === A2UI.action.navigate,
            marginTop: options.spacingTop,
          };
        }
        const fillsRow = Boolean(
          options.fillRow && component.weight === undefined
        );
        return {
          kind: 'button',
          key: component.id,
          id: component.id,
          label: visibleLabel,
          treatment: getButtonTreatment(component, Boolean(options.fillRow)),
          disabled,
          consumed: actionConsumed,
          destructive,
          fillsRow,
          pairRow: Boolean(options.pairRow),
          alignSelf: fillsRow
            ? 'stretch'
            : options.parentAlign === 'center'
              ? 'center'
              : 'flex-start',
          inInnerCard: (options.cardDepth ?? 0) >= 2,
          flex: getComponentFlex(component),
          marginTop:
            options.spacingTop ??
            (component.action.event.name === A2UI.action.requestCreditIncrease
              ? 24
              : options.standaloneControlTopMargin
                ? CHOICE_CONTROL_OUTER_MARGIN
                : undefined),
        };
      }
      case 'Choice': {
        const durableSelection = getConsumedA2UISelection?.(
          surfaceId,
          component.id
        );
        const selectedOption =
          component.options.find(
            (option) => option.id === locallyConsumedChoices[component.id]
          ) ??
          (durableSelection
            ? component.options.find(
                (option) => option.id === durableSelection.optionId
              )
            : undefined) ??
          component.options.find(
            (option) =>
              option.action.event.name === A2UI.action.sendMessage &&
              option.action.event.context.text.trim() ===
                consumedA2UIMessageText?.trim()
          );
        const choiceConsumed =
          Boolean(selectedOption) || Boolean(durableSelection);
        const grouped = component.options.length > 1;
        return {
          kind: 'choice',
          key: component.id,
          id: component.id,
          grouped,
          compact:
            grouped &&
            component.options.every(
              (option) => !option.icon && !option.description
            ),
          marginTop: options.spacingTop ?? CHOICE_CONTROL_OUTER_MARGIN,
          options: component.options.map((option, index) => ({
            id: option.id,
            label: option.label,
            description: option.description,
            icon: option.icon,
            accent: option.accent ?? 'neutral',
            // The accent is normally carried by the icon chip. An option
            // that asks for one without an icon would otherwise render
            // identically to a neutral card — the accent silently doing
            // nothing — so let the card itself carry it instead. A single
            // accented card in a message reads as the thing to tap; the
            // multi-option pickers all have icons and are untouched.
            accentedCard: Boolean(
              option.accent && option.accent !== 'neutral' && !option.icon
            ),
            selected: selectedOption?.id === option.id,
            disabled:
              choiceConsumed ||
              (isConsumableA2UIAction(option.action) &&
                Boolean(areA2UISelectionsPending)) ||
              !canAct ||
              isA2UIActionAvailable?.(option.action) === false,
            last: index === component.options.length - 1,
          })),
        };
      }
      case 'SmallChoice': {
        const durableSelection = getConsumedA2UISelection?.(
          surfaceId,
          component.id
        );
        const provisionSelection =
          component.action.event.name === A2UI.action.provisionAgent &&
          isA2UIActionConsumed?.(component.action) === true &&
          provisionedAgentTopics?.length
            ? {
                type: 'tlon-a2ui-selection' as const,
                version: 1 as const,
                surfaceId,
                componentId: component.id,
                values: provisionedAgentTopics,
              }
            : undefined;
        return {
          kind: 'smallChoice',
          key: component.id,
          component,
          canSend:
            canAct &&
            canSendA2UIResponse !== false &&
            !(
              isConsumableA2UIAction(component.action) &&
              areA2UISelectionsPending
            ) &&
            (component.action.event.name !== A2UI.action.provisionAgent ||
              isA2UIActionAvailable?.(component.action) !== false),
          consumedSelection: durableSelection ?? provisionSelection,
          marginTop: options.spacingTop ?? CHOICE_CONTROL_OUTER_MARGIN,
        };
      }
      case 'McpConnect':
        if (!canUseAgentProviderControls) return null;
        return {
          kind: 'mcpConnect',
          key: component.id,
          component,
          configuredProviderIds: getConfiguredAgentProviderIds?.(
            component.configureAction
          ),
          completionConsumed: Boolean(
            component.completionAction &&
            (getConsumedA2UISelection?.(surfaceId, component.id) ||
              isA2UIActionConsumed?.(component.completionAction))
          ),
          completionSelection: component.completionAction
            ? buildActionSelection(
                a2uiSourcePostId,
                surfaceId,
                component.id,
                component.completionAction
              )
            : undefined,
          canConfigure:
            isA2UIActionAvailable?.(component.configureAction) !== false,
          canComplete: Boolean(
            component.completionAction &&
            isA2UIActionAvailable?.(component.completionAction) !== false
          ),
          marginTop: options.spacingTop ?? CHOICE_CONTROL_OUTER_MARGIN,
        };
    }
  };

  return resolve(rootId);
}

function getTextStyle(component: A2UI.Text) {
  // One title size for every heading level below h1; h5 reads as an
  // emphasised label. h1 keeps the app's display size.
  switch (component.variant) {
    case 'h1':
      return undefined;
    case 'h2':
    case 'h3':
    case 'h4':
      return A2UI_TYPE.title;
    case 'h5':
      return A2UI_TYPE.labelStrong;
    case 'caption':
      return A2UI_TYPE.note;
    default:
      return A2UI_TYPE.body;
  }
}

function isHeading(component: A2UI.Component | undefined) {
  return (
    component?.component === 'Text' &&
    (component.variant === 'h1' ||
      component.variant === 'h2' ||
      component.variant === 'h3' ||
      component.variant === 'h4')
  );
}

/** A row of two or more buttons and nothing else: a card's answers. */
function isButtonRow(
  component: A2UI.Component | undefined,
  components: Map<string, A2UI.Component>
) {
  return (
    component?.component === 'Row' &&
    component.children.length > 1 &&
    component.children.every(
      (child) => components.get(child)?.component === 'Button'
    )
  );
}

/** A line of text, or a row holding only text, such as a kicker and status. */
function isTextLine(
  component: A2UI.Component,
  components: Map<string, A2UI.Component>
) {
  if (component.component === 'Text') return true;
  return (
    component.component === 'Row' &&
    component.children.every(
      (child) => components.get(child)?.component === 'Text'
    )
  );
}

/** A row holding only borderless buttons, which draw as links. */
function isLinkRow(
  component: A2UI.Component | undefined,
  components: Map<string, A2UI.Component>
) {
  return (
    component?.component === 'Row' &&
    component.children.length > 0 &&
    component.children.every((child) => {
      const button = components.get(child);
      return button?.component === 'Button' && button.variant === 'borderless';
    })
  );
}

/**
 * Captions that sit right after a person or group row join that row's handle
 * line, such as "wants to DM the bot" in a pending request.
 */
function getEntityDetails(
  children: string[],
  components: Map<string, A2UI.Component>
) {
  const details = new Map<string, string>();
  const joined = new Set<string>();
  children.forEach((id, index) => {
    const component = components.get(id);
    const next = components.get(children[index + 1]);
    if (
      component?.component === 'Text' &&
      A2UI.getTextHints(component).entity &&
      next?.component === 'Text' &&
      next.variant === 'caption' &&
      isPlainText(next)
    ) {
      details.set(id, next.text);
      joined.add(next.id);
    }
  });
  return { details, joined };
}

/** Plain text with an icon: one item of a list, such as a planned channel. */
function isListItem(component: A2UI.Component | undefined) {
  if (component?.component !== 'Text') return false;
  const hints = A2UI.getTextHints(component);
  return Boolean(hints.icon) && !hints.role && !hints.entity;
}

/** Captions right after a list item are its subtitle. */
function getListItemDetails(
  children: string[],
  components: Map<string, A2UI.Component>
) {
  const details = new Map<string, string>();
  const joined = new Set<string>();
  children.forEach((id, index) => {
    const next = components.get(children[index + 1]);
    if (
      isListItem(components.get(id)) &&
      next?.component === 'Text' &&
      next.variant === 'caption' &&
      isPlainText(next)
    ) {
      details.set(id, next.text);
      joined.add(next.id);
    }
  });
  return { details, joined };
}

/** Space above a column child, following the design's rhythm. */
function getStackSpacing(
  previous: A2UI.Component | undefined,
  current: A2UI.Component | undefined,
  components: Map<string, A2UI.Component>,
  inInnerCard: boolean
) {
  if (!previous || !current) return 0;
  // A list's rows sit edge to edge, divided by hairlines.
  if (isListItem(current)) {
    return isListItem(previous) ? 0 : A2UI_SPACE.beforeList;
  }
  if (isButtonRow(current, components)) {
    return inInnerCard
      ? A2UI_SPACE.beforeInnerButtons
      : A2UI_SPACE.beforeButtons;
  }
  // A short line, or a row of them, before a heading is its kicker.
  if (isHeading(current) && isTextLine(previous, components)) {
    return A2UI_SPACE.afterKicker;
  }
  if (isHeading(previous)) return A2UI_SPACE.afterTitle;
  if (isLinkRow(current, components)) return A2UI_SPACE.beforeLink;
  if (
    previous.component === 'Text' &&
    A2UI.getTextHints(previous).entity &&
    current.component === 'Text'
  ) {
    return A2UI_SPACE.afterEntity;
  }
  if (previous.component === 'Card' && current.component === 'Card') {
    return A2UI_SPACE.betweenInnerCards;
  }
  if (previous.component === 'Text' && current.component === 'Text') {
    return A2UI_SPACE.line;
  }
  return A2UI_SPACE.block;
}

function getTextColor(component: A2UI.Text) {
  return component.variant === 'caption' ? '$secondaryText' : '$primaryText';
}

function getComponentGap(
  component: A2UI.Container,
  components: Map<string, A2UI.Component>
) {
  const isTextOnly = component.children.every(
    (child) => components.get(child)?.component === 'Text'
  );

  if (isTextOnly) {
    return component.component === 'Row' ? 6 : 4;
  }

  return 8;
}

function hasButtonChild(
  component: A2UI.Container,
  components: Map<string, A2UI.Component>
) {
  return component.children.some(
    (child) => components.get(child)?.component === 'Button'
  );
}

function collectCardScope(
  childId: string,
  components: Map<string, A2UI.Component>,
  isButtonUsed: (component: A2UI.Button) => boolean
): CardScope {
  let answer: CardAnswer | undefined;
  let hasStatusText = false;
  const visit = (id: string, depth: number) => {
    const component = components.get(id);
    if (!component || depth > 8) return;
    switch (component.component) {
      case 'Row':
      case 'Column':
        component.children.forEach((child) => visit(child, depth + 1));
        return;
      case 'Text':
        if (A2UI.getTextHints(component).role === 'status') {
          hasStatusText = true;
        }
        return;
      case 'Button': {
        if (answer || !isButtonUsed(component)) return;
        const hints = A2UI.getButtonHints(component);
        if (!hints.resultLabel && !hints.statusLabel) return;
        answer = {
          buttonId: component.id,
          resultLabel: hints.resultLabel,
          statusLabel: hints.statusLabel,
          tone:
            hints.tone === 'destructive'
              ? 'destructive'
              : isPrimaryButton(component)
                ? 'positive'
                : 'neutral',
        };
        return;
      }
      // A nested card answers for itself.
      default:
        return;
    }
  };
  visit(childId, 0);
  return { answer, hasStatusText };
}

function isPlainText(component: A2UI.Component | undefined) {
  if (component?.component !== 'Text') return false;
  const hints = A2UI.getTextHints(component);
  return !hints.entity && !hints.role;
}

/**
 * Whether a column child is plain text in a run that starts right after a
 * person or group row, such as the reason and message under a requester.
 */
function followsEntityRow(
  children: string[],
  index: number,
  components: Map<string, A2UI.Component>
) {
  const current = components.get(children[index]);
  if (!isPlainText(current) && !isLinkRow(current, components)) return false;
  for (let previous = index - 1; previous >= 0; previous -= 1) {
    const component = components.get(children[previous]);
    if (isLinkRow(component, components)) continue;
    if (component?.component !== 'Text') return false;
    if (A2UI.getTextHints(component).entity) return true;
    if (!isPlainText(component)) return false;
  }
  return false;
}

function isPrimaryButton(component: A2UI.Button) {
  return (
    component.variant === 'primary' ||
    component.action.event.name === A2UI.action.requestCreditIncrease
  );
}

function getButtonTreatment(component: A2UI.Button, inButtonRow: boolean) {
  // Buttons sharing a row all get a surface, so a borderless answer such as
  // Block reads as one of the choices rather than a stray link.
  return getA2UICardButtonStyle(
    isPrimaryButton(component)
      ? 'primary'
      : component.variant === 'borderless' && !inButtonRow
        ? 'borderless'
        : 'secondary'
  );
}

function getJustifyContent(justify?: A2UI.Container['justify']) {
  switch (justify) {
    case 'center':
      return 'center';
    case 'end':
      return 'flex-end';
    case 'spaceBetween':
      return 'space-between';
    case 'spaceAround':
      return 'space-around';
    default:
      return 'flex-start';
  }
}

function getAlignItems(
  align?: A2UI.Container['align'],
  fallback: 'center' | 'stretch' = 'center'
) {
  switch (align) {
    case 'start':
      return 'flex-start';
    case 'center':
      return 'center';
    case 'end':
      return 'flex-end';
    case 'stretch':
      return 'stretch';
    default:
      return fallback;
  }
}

function getComponentFlex(component: A2UI.Component) {
  return component.weight === undefined ? undefined : component.weight;
}

/**
 * Text centres its lines when its container centres things across the line:
 * a column's `align`, or a row's `justify` (a row's `align` is vertical).
 */
function getTextAlign({ parentAlign, rowJustify }: ResolveOptions) {
  const centered = rowJustify
    ? rowJustify === 'center'
    : parentAlign === 'center';
  return centered ? 'center' : undefined;
}

export function getComponentText(
  component: A2UI.Component | undefined,
  components: Map<string, A2UI.Component>
): string {
  if (!component) {
    return '';
  }
  switch (component.component) {
    case 'Text':
      return component.text;
    case 'Button':
    case 'Card':
      return getComponentText(components.get(component.child), components);
    case 'Row':
    case 'Column':
      return component.children
        .map((child) => getComponentText(components.get(child), components))
        .filter(Boolean)
        .join(' ');
    case 'Choice':
    case 'SmallChoice':
      // Text extraction feeds previews and labels: the option titles are the
      // meaningful summary of a choice group.
      return component.options.map((option) => option.label).join(', ');
    case 'McpConnect':
      return component.seeAllLabel;
    case 'Divider':
      return '';
  }
}
