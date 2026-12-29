import type { PostBlobDataEntryA2UISelection } from '@tloncorp/api';
import { A2UI, type A2UIBlockData } from '@tloncorp/shared/logic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  buildActionSelection,
  isConsumableA2UIAction,
  resolveA2UICard,
} from './a2uiCardModel';
import {
  AGENT_TASK_PLAN_AUTO_PROVISION_COMPONENT_ID,
  claimAutomaticProvisionRetry,
  clearFailedAutomaticProvision,
  isComponentReachableFromRoot,
  shouldAttemptAutomaticProvision,
  trackAutomaticProvisionReceipt,
} from './autoProvision';
import type { ContentContextProps } from './contentUtils';

/**
 * A bot card's state and handlers: which buttons are pending or used, which
 * choices were made, and the automatic provisioning some cards start. It
 * describes the card with resolveA2UICard for whichever renderer draws it,
 * and takes presses by component id.
 */
export function useA2UICard(
  block: A2UIBlockData,
  context: ContentContextProps
) {
  const {
    a2uiSourcePostId,
    areA2UISelectionsPending,
    canSendA2UIResponse,
    canUseAgentProviderControls,
    consumedA2UIMessageText,
    getConfiguredAgentProviderIds,
    getConsumedA2UISelection,
    isA2UIActionAvailable,
    isA2UIActionConsumed,
    onA2UIAction,
    provisionedAgentTopics,
  } = context;
  const [locallyConsumedComponentIds, setLocallyConsumedComponentIds] =
    useState<string[]>([]);
  const [locallyConsumedChoices, setLocallyConsumedChoices] = useState<
    Record<string, string>
  >({});
  const [pendingButtonIds, setPendingButtonIds] = useState<string[]>([]);
  const [failedAutoProvisionSurfaceIds, setFailedAutoProvisionSurfaceIds] =
    useState<string[]>([]);
  const buttonPressLocksRef = useRef(new Set<string>());
  const autoProvisionAttemptsRef = useRef(new Set<string>());
  const observedAutoProvisionReceiptsRef = useRef(new Set<string>());
  const autoProvisionRetryLocksRef = useRef(new Set<string>());
  const choicePressLocksRef = useRef(new Set<string>());
  const smallChoiceSubmitLocksRef = useRef(new Set<string>());
  const update = A2UI.getUpdateMessage(block.a2ui);
  const root = A2UI.getRootComponentId(block.a2ui);
  const surfaceId =
    A2UI.getCreateMessage(block.a2ui)?.createSurface.surfaceId ??
    'unknown-surface';
  const components = useMemo(() => {
    return new Map(
      update?.updateComponents.components.map((component) => [
        component.id,
        component,
      ]) ?? []
    );
  }, [update]);

  const handleButtonPress = useCallback(
    async (component: A2UI.Button) => {
      if (
        buttonPressLocksRef.current.has(component.id) ||
        (component.action.event.name === A2UI.action.sendMessage &&
          !component.action.event.context.text.trim())
      ) {
        return false;
      }

      const consumeAction = isConsumableA2UIAction(component.action);
      buttonPressLocksRef.current.add(component.id);
      setPendingButtonIds((previous) =>
        previous.includes(component.id) ? previous : [...previous, component.id]
      );
      try {
        await onA2UIAction?.(
          component.action,
          consumeAction
            ? buildActionSelection(
                a2uiSourcePostId,
                surfaceId,
                component.id,
                component.action
              )
            : undefined
        );
        if (consumeAction) {
          setLocallyConsumedComponentIds((previous) =>
            previous.includes(component.id)
              ? previous
              : [...previous, component.id]
          );
        }
        if (component.id === AGENT_TASK_PLAN_AUTO_PROVISION_COMPONENT_ID) {
          setFailedAutoProvisionSurfaceIds((previous) =>
            clearFailedAutomaticProvision(previous, surfaceId)
          );
        }
        return true;
      } catch (error) {
        console.error('A2UI button action failed', error);
        buttonPressLocksRef.current.delete(component.id);
        return false;
      } finally {
        setPendingButtonIds((previous) =>
          previous.filter((componentId) => componentId !== component.id)
        );
        if (!consumeAction) {
          buttonPressLocksRef.current.delete(component.id);
        }
      }
    },
    [a2uiSourcePostId, onA2UIAction, surfaceId]
  );

  useEffect(() => {
    const component = components.get(
      AGENT_TASK_PLAN_AUTO_PROVISION_COMPONENT_ID
    );
    if (!component || component.component !== 'Button' || !onA2UIAction) {
      return;
    }
    if (
      !shouldAttemptAutomaticProvision({
        componentId: component.id,
        actionName: component.action.event.name,
        componentReachable: isComponentReachableFromRoot(
          root,
          component.id,
          components
        ),
        componentDisabled: component.disabled === true,
        selectionsPending: Boolean(areA2UISelectionsPending),
        actionAvailable: isA2UIActionAvailable?.(component.action) !== false,
        consumed: Boolean(
          getConsumedA2UISelection?.(surfaceId, component.id) ||
          isA2UIActionConsumed?.(component.action) === true
        ),
        attemptedThisMount:
          autoProvisionAttemptsRef.current.has(surfaceId) ||
          observedAutoProvisionReceiptsRef.current.has(surfaceId) ||
          failedAutoProvisionSurfaceIds.includes(surfaceId),
      })
    ) {
      return;
    }

    // This is the automatic handoff from a completed model interview to the
    // existing owner-authenticated provision coordinator. One mount makes one
    // attempt; durable selection/provision receipts suppress remount retries.
    autoProvisionAttemptsRef.current.add(surfaceId);
    void handleButtonPress(component).then((succeeded) => {
      if (!succeeded) {
        setFailedAutoProvisionSurfaceIds((previous) =>
          previous.includes(surfaceId) ? previous : [...previous, surfaceId]
        );
      }
    });
  }, [
    areA2UISelectionsPending,
    components,
    failedAutoProvisionSurfaceIds,
    getConsumedA2UISelection,
    handleButtonPress,
    isA2UIActionAvailable,
    isA2UIActionConsumed,
    onA2UIAction,
    root,
    surfaceId,
  ]);

  useEffect(() => {
    const component = components.get(
      AGENT_TASK_PLAN_AUTO_PROVISION_COMPONENT_ID
    );
    if (!component || component.component !== 'Button') {
      return;
    }
    const consumed = Boolean(
      getConsumedA2UISelection?.(surfaceId, component.id) ||
      isA2UIActionConsumed?.(component.action) === true
    );
    const transition = trackAutomaticProvisionReceipt({
      observedReceipts: observedAutoProvisionReceiptsRef.current,
      activeAttempts: autoProvisionAttemptsRef.current,
      surfaceId,
      consumed,
    });
    if (transition === 'failed') {
      buttonPressLocksRef.current.delete(component.id);
      setFailedAutoProvisionSurfaceIds((previous) =>
        previous.includes(surfaceId) ? previous : [...previous, surfaceId]
      );
    }
  }, [components, getConsumedA2UISelection, isA2UIActionConsumed, surfaceId]);

  const handleChoicePress = useCallback(
    async (
      componentId: string,
      optionId: string,
      action: A2UI.ChoiceOption['action']
    ) => {
      if (
        choicePressLocksRef.current.has(componentId) ||
        (action.event.name === A2UI.action.sendMessage &&
          !action.event.context.text.trim())
      ) {
        return;
      }

      // Lock synchronously, before React can re-render, so two rapid taps on
      // different options still produce exactly one owner reply.
      const consumeAction = isConsumableA2UIAction(action);
      choicePressLocksRef.current.add(componentId);
      if (consumeAction) {
        setLocallyConsumedChoices((previous) => ({
          ...previous,
          [componentId]: optionId,
        }));
      }
      try {
        await onA2UIAction?.(
          action,
          consumeAction
            ? buildActionSelection(
                a2uiSourcePostId,
                surfaceId,
                componentId,
                action,
                optionId
              )
            : undefined
        );
      } catch {
        choicePressLocksRef.current.delete(componentId);
        if (consumeAction) {
          durableConsumptionObservedRef.current.delete(componentId);
          setLocallyConsumedChoices((previous) => {
            const next = { ...previous };
            delete next[componentId];
            return next;
          });
        }
      } finally {
        // Navigation and other reusable actions only need an in-flight lock;
        // once the action completes, the same control should remain tappable.
        if (!consumeAction) {
          choicePressLocksRef.current.delete(componentId);
        }
      }
    },
    [a2uiSourcePostId, onA2UIAction, surfaceId]
  );

  const handleSmallChoiceSubmit = useCallback(
    async (
      action: A2UI.ButtonAction,
      selection: PostBlobDataEntryA2UISelection
    ) => {
      const componentId = selection.componentId;
      if (smallChoiceSubmitLocksRef.current.has(componentId)) {
        throw new Error('A2UI SmallChoice submission is already in progress');
      }
      smallChoiceSubmitLocksRef.current.add(componentId);
      try {
        await onA2UIAction?.(action, selection);
      } catch (error) {
        smallChoiceSubmitLocksRef.current.delete(componentId);
        throw error;
      }
    },
    [onA2UIAction]
  );

  const durableConsumptionObservedRef = useRef(new Set<string>());
  useEffect(() => {
    const localIds = new Set([
      ...locallyConsumedComponentIds,
      ...Object.keys(locallyConsumedChoices),
      ...smallChoiceSubmitLocksRef.current,
    ]);
    const deletedIds: string[] = [];

    localIds.forEach((componentId) => {
      if (getConsumedA2UISelection?.(surfaceId, componentId)) {
        durableConsumptionObservedRef.current.add(componentId);
      } else if (durableConsumptionObservedRef.current.has(componentId)) {
        durableConsumptionObservedRef.current.delete(componentId);
        buttonPressLocksRef.current.delete(componentId);
        choicePressLocksRef.current.delete(componentId);
        smallChoiceSubmitLocksRef.current.delete(componentId);
        deletedIds.push(componentId);
      }
    });

    if (!deletedIds.length) return;
    const deleted = new Set(deletedIds);
    setLocallyConsumedComponentIds((current) =>
      current.filter((componentId) => !deleted.has(componentId))
    );
    setLocallyConsumedChoices((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([componentId]) => !deleted.has(componentId)
        )
      )
    );
  }, [
    getConsumedA2UISelection,
    locallyConsumedChoices,
    locallyConsumedComponentIds,
    surfaceId,
  ]);

  const isButtonUsed = useCallback(
    (component: A2UI.Button) =>
      isConsumableA2UIAction(component.action) &&
      (locallyConsumedComponentIds.includes(component.id) ||
        Boolean(getConsumedA2UISelection?.(surfaceId, component.id)) ||
        isA2UIActionConsumed?.(component.action) === true),
    [
      getConsumedA2UISelection,
      isA2UIActionConsumed,
      locallyConsumedComponentIds,
      surfaceId,
    ]
  );

  const node = useMemo(
    () =>
      root
        ? resolveA2UICard(root, {
            a2uiSourcePostId,
            areA2UISelectionsPending,
            canAct: Boolean(onA2UIAction),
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
          })
        : null,
    [
      a2uiSourcePostId,
      areA2UISelectionsPending,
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
      onA2UIAction,
      pendingButtonIds,
      provisionedAgentTopics,
      root,
      surfaceId,
    ]
  );

  const pressButton = useCallback(
    (componentId: string) => {
      const component = components.get(componentId);
      if (component?.component === 'Button') {
        void handleButtonPress(component);
      }
    },
    [components, handleButtonPress]
  );

  const pressChoice = useCallback(
    (componentId: string, optionId: string) => {
      const component = components.get(componentId);
      const option =
        component?.component === 'Choice'
          ? component.options.find((candidate) => candidate.id === optionId)
          : undefined;
      if (option) {
        void handleChoicePress(componentId, optionId, option.action);
      }
    },
    [components, handleChoicePress]
  );

  const failedAutoProvision = failedAutoProvisionSurfaceIds.includes(surfaceId)
    ? components.get(AGENT_TASK_PLAN_AUTO_PROVISION_COMPONENT_ID)
    : undefined;
  const retryButton =
    failedAutoProvision?.component === 'Button'
      ? failedAutoProvision
      : undefined;

  const retryAutoProvision = useCallback(() => {
    if (
      !retryButton ||
      !claimAutomaticProvisionRetry(
        autoProvisionRetryLocksRef.current,
        surfaceId
      )
    ) {
      return;
    }
    autoProvisionAttemptsRef.current.delete(surfaceId);
    setFailedAutoProvisionSurfaceIds((previous) =>
      previous.filter((id) => id !== surfaceId)
    );
    autoProvisionAttemptsRef.current.add(surfaceId);
    void handleButtonPress(retryButton)
      .then((succeeded) => {
        if (!succeeded) {
          setFailedAutoProvisionSurfaceIds((previous) =>
            previous.includes(surfaceId) ? previous : [...previous, surfaceId]
          );
        }
      })
      .finally(() => {
        autoProvisionRetryLocksRef.current.delete(surfaceId);
      });
  }, [handleButtonPress, retryButton, surfaceId]);

  return {
    node,
    /** Present when automatic provisioning failed and can be retried. */
    autoProvisionRetry: retryButton
      ? { pending: pendingButtonIds.includes(retryButton.id) }
      : null,
    pressButton,
    pressChoice,
    retryAutoProvision,
    submitSmallChoice: handleSmallChoiceSubmit,
    onA2UIAction,
    selectionsPending: areA2UISelectionsPending,
    surfaceId,
    sourcePostId: a2uiSourcePostId,
  };
}
