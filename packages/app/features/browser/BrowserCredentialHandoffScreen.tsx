import { browserCardKey } from './browserCardKey';
import type {
  BrowserLoginChoice,
  SavedBrowserLogin,
} from '@tloncorp/api/client/browserVault';
import { createDevLogger } from '@tloncorp/shared';
import { Button, Icon, Text } from '@tloncorp/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyDownEvent } from 'react-native';
import { View, XStack, YStack, isWeb } from 'tamagui';

import type { BrowserCredentialHandoffParams } from '../../navigation/types';
import { SettingsContentScrollView } from '../../ui';
import { ActionSheet } from '../../ui/components/ActionSheet';
import {
  type BrowserCredentialHandoff,
  BrowserFormError,
  authorizeBrowserLogins,
  authorizeBrowserViewer,
  beginBrowserCredentialHandoff,
  cancelBrowserCredentialHandoff,
  submitBrowserCredentials,
  supportsSavedLogins,
  trustedBrowserViewerUrl,
  validBrowserFormValues,
} from './browserCredentialHandoff';
import { useBrowserCredentialHandoff } from './BrowserCredentialHandoffContext';
import { BrowserViewerModal } from './BrowserViewerModal';
import { BrowserSecureFields } from './BrowserSecureFields';

import {
  fetchSecureEntryState,
  rememberSecureEntry,
  secureEntryCache,
  secureEntryMessages,
  type SecureEntryState,
} from './browserSecureEntryState';

const logger = createDevLogger('BrowserCredentialHandoffScreen', false);
const OTP_RECEIPT_INTERVAL_MS = 2000;
const OTP_SUBMISSION_TIMEOUT_MS = 20000;
const OTP_RECOVERY =
  'Return to the conversation and ask your bot to check the page or request a new code.';

const SAVE_NOTICES = {
  saved: 'Login saved for this bot.',
  pending: 'Login saving continues in the next secure step.',
  failed: 'Your login was entered, but could not be saved.',
};

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Could not connect to the browser form.';
}

async function readReceipt(url: string, signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 10000);
  try {
    return await fetchSecureEntryState(url, controller.signal);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

export function BrowserCredentialHandoffContent({
  handoffId,
  loginApproval,
  onClose,
  open = true,
}: BrowserCredentialHandoffParams & {
  onClose(): void;
  open?: boolean;
}) {
  const [handoff, setHandoff] = useState<BrowserCredentialHandoff>();
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [filled, setFilled] = useState(false);
  const [noSecureForm, setNoSecureForm] = useState(false);
  const [liveViewer, setLiveViewer] = useState<{
    url: string;
    handoffId: string;
  }>();
  const [error, setError] = useState<string>();
  const [ended, setEnded] = useState(false);
  const [terminalState, setTerminalState] = useState<SecureEntryState>();
  const [authorization, setAuthorization] = useState<{
    fillUrl: string;
    grant: string;
    accounts: SavedBrowserLogin[];
  }>();
  const [vaultError, setVaultError] = useState<string>();
  const [enteringNewLogin, setEnteringNewLogin] = useState(false);
  const [choice, setChoice] = useState<{
    mode: 'use' | 'update';
    record: BrowserLoginChoice;
  }>();
  const [saveStatus, setSaveStatus] = useState<keyof typeof SAVE_NOTICES>();
  const saveNotice = saveStatus ? SAVE_NOTICES[saveStatus] : undefined;
  const { resolve, discard } = useBrowserCredentialHandoff();
  const activeHandoffs = useRef(new Set<string>());
  const outcomes = useRef(new Map<string, 'completed' | 'canceled'>());
  const submittingRef = useRef(false);
  const codeAttempted = useRef(false);
  const requestController = useRef<AbortController | undefined>(undefined);
  const enteringCode = handoff?.fields.some(
    (field) => field.purpose === 'one-time-code'
  );
  const vaultEligible = !!handoff?.vault && supportsSavedLogins(handoff);
  const approvingSavedLogin = !!loginApproval;
  const vaultAuth =
    vaultEligible && authorization?.fillUrl === handoff?.fillUrl
      ? authorization
      : undefined;
  const usernameField = handoff?.fields.find(
    (field) => field.purpose === 'username'
  );
  const saveLabel =
    (usernameField ? values[usernameField.id]?.slice(0, 256) : undefined) ||
    vaultAuth?.accounts.find((account) => account.id === choice?.record.id)
      ?.label ||
    (handoff ? new URL(handoff.origin).hostname : undefined);
  const choiceIsCurrent =
    !choice ||
    !!vaultAuth?.accounts.some(
      (account) =>
        account.id === choice.record.id &&
        account.revision === choice.record.revision
    );
  const canSubmit =
    !!handoff &&
    (!approvingSavedLogin || choice?.mode === 'use') &&
    choiceIsCurrent &&
    (choice?.mode === 'use' || validBrowserFormValues(handoff, values)) &&
    (!vaultEligible || !!vaultAuth);

  const clearSavedLoginSelection = useCallback(() => {
    setSaveStatus((status) => (status === 'pending' ? undefined : status));
    setChoice(undefined);
    setEnteringNewLogin(false);
  }, []);

  useEffect(() => {
    setAuthorization(undefined);
    if (!handoff || !vaultEligible) return;
    setVaultError(undefined);
    const controller = new AbortController();
    void authorizeBrowserLogins(handoff, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setAuthorization({ ...result, fillUrl: handoff.fillUrl });
        if (approvingSavedLogin) {
          const requested = loginApproval?.record;
          const account = requested
            ? result.accounts.find(
                (account) =>
                  account.id === requested.id &&
                  account.revision === requested.revision
              )
            : result.accounts.length === 1
              ? result.accounts[0]
              : undefined;
          if (account) {
            setChoice({
              mode: 'use',
              record: { id: account.id, revision: account.revision },
            });
          } else if (requested || !result.accounts.length) {
            setVaultError(
              'This saved login is no longer available. Cancel and ask your bot to check again.'
            );
          }
        } else if (result.accounts.length === 1) {
          const account = result.accounts[0];
          setChoice({
            mode: 'use',
            record: { id: account.id, revision: account.revision },
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          logger.trackError('Browser saved-login authorization failed');
          clearSavedLoginSelection();
          setVaultError(
            approvingSavedLogin
              ? 'Could not load the saved login. Cancel or try again.'
              : 'Could not connect to saved logins. Try again before entering your login.'
          );
        }
      });
    return () => controller.abort();
  }, [
    handoff,
    vaultEligible,
    approvingSavedLogin,
    loginApproval,
    clearSavedLoginSelection,
  ]);

  useEffect(() => {
    if (vaultAuth && choice && !choiceIsCurrent) {
      clearSavedLoginSelection();
      setVaultError(
        'This saved login changed or was deleted. Enter your login or choose it again.'
      );
    }
  }, [vaultAuth, choice, choiceIsCurrent, clearSavedLoginSelection]);

  const load = useCallback(
    async (signal?: AbortSignal, openWhenMissing = true) => {
      setValues({});
      setHandoff(undefined);
      setFilled(false);
      setAttempted(false);
      clearSavedLoginSelection();
      setSaveStatus(undefined);
      setVaultError(undefined);
      setNoSecureForm(false);
      setError(undefined);
      setEnded(false);
      setTerminalState(undefined);
      const viewerUrl = resolve(handoffId);
      if (!viewerUrl) {
        setError('Reopen the secure browser form from the conversation.');
        setLoading(false);
        return;
      }
      let trustedUrl: string | undefined;
      try {
        trustedUrl = trustedBrowserViewerUrl(viewerUrl);
        let state: SecureEntryState | undefined;
        try {
          const cached = await secureEntryCache.getValue();
          state =
            cached?.[browserCardKey(trustedUrl)]?.state ??
            (await readReceipt(trustedUrl, signal));
        } catch {
          if (!signal?.aborted)
            logger.trackError(
              'Secure entry receipt unavailable; loading the form'
            );
        }
        if (signal?.aborted) return;
        if (state) {
          await rememberSecureEntry(trustedUrl, state);
          setTerminalState(state);
          setEnded(true);
          setLoading(false);
          return;
        }
        const next = await beginBrowserCredentialHandoff(trustedUrl, signal);
        if (!signal?.aborted) {
          setHandoff(next);
        }
      } catch (nextError) {
        if (signal?.aborted) return;
        if (
          nextError instanceof BrowserFormError &&
          nextError.code !== 'handoff_complete' &&
          (nextError.status === 404 ||
            (!openWhenMissing && nextError.status === 409)) &&
          trustedUrl
        ) {
          setNoSecureForm(true);
          if (!isWeb && openWhenMissing && !loginApproval) {
            Keyboard.dismiss();
            try {
              const ownerUrl = await authorizeBrowserViewer(trustedUrl);
              if (!signal?.aborted) setLiveViewer({ url: ownerUrl, handoffId });
            } catch {
              setError('The browser could not be authorized. Try again.');
            }
          }
        } else {
          setEnded(
            nextError instanceof BrowserFormError &&
              (nextError.code === 'handoff_complete' ||
                nextError.status === 410)
          );
          if (
            nextError instanceof BrowserFormError &&
            (nextError.code === 'handoff_complete' || nextError.status === 410)
          ) {
            const state = nextError.status === 410 ? 'expired' : 'ended';
            await rememberSecureEntry(viewerUrl, state);
            setTerminalState(state);
          } else setError(errorMessage(nextError));
        }
      }
      if (!signal?.aborted) setLoading(false);
    },
    [handoffId, resolve, clearSavedLoginSelection, loginApproval]
  );

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    requestController.current = controller;
    void load(controller.signal);
    return () => controller.abort();
  }, [load, open]);

  useEffect(() => {
    const active = activeHandoffs.current;
    active.add(handoffId);
    return () => {
      active.delete(handoffId);
      // Retain the in-memory handoff during Strict Mode's effect replay.
      queueMicrotask(() => {
        if (!active.has(handoffId)) {
          discard(handoffId);
        }
      });
    };
  }, [discard, handoffId]);

  const finishHandoff = useCallback(() => {
    outcomes.current.set(handoffId, 'completed');
    discard(handoffId);
    if (activeHandoffs.current.has(handoffId)) onClose();
  }, [discard, handoffId, onClose]);

  const settleCodeEntry = useCallback(
    (viewerUrl: string, state: SecureEntryState) => {
      requestController.current?.abort();
      setValues({});
      setHandoff(undefined);
      setSubmitting(false);
      void rememberSecureEntry(viewerUrl, state);
      if (state === 'used') {
        finishHandoff();
      } else {
        setTerminalState(state);
        setEnded(true);
        setError(OTP_RECOVERY);
      }
    },
    [finishHandoff]
  );

  useEffect(() => {
    if (!open || !enteringCode) return;
    const viewerUrl = resolve(handoffId);
    const signal = requestController.current?.signal;
    if (!viewerUrl || !signal) return;
    let timer: ReturnType<typeof setTimeout>;
    const receipt = new AbortController();
    let reported = false;
    const refresh = async () => {
      if (signal.aborted) return;
      try {
        const state = await readReceipt(viewerUrl, receipt.signal);
        if (receipt.signal.aborted || signal.aborted) return;
        // A receipt can expire while a fill started before expiry is still
        // returning. Let the submission response settle that attempt.
        if (state === 'used' || (state && !submittingRef.current)) {
          settleCodeEntry(viewerUrl, state);
          return;
        }
      } catch {
        if (!receipt.signal.aborted && !signal.aborted && !reported) {
          logger.trackError('Verification code receipt could not load');
          reported = true;
        }
      }
      if (!receipt.signal.aborted && !signal.aborted)
        timer = setTimeout(refresh, OTP_RECEIPT_INTERVAL_MS);
    };
    // Preparing the form already checked the receipt. Recheck while it is open.
    timer = setTimeout(refresh, OTP_RECEIPT_INTERVAL_MS);
    return () => {
      clearTimeout(timer);
      receipt.abort();
    };
  }, [open, enteringCode, resolve, handoffId, settleCodeEntry]);

  const fillFields = useCallback(async () => {
    const signal = requestController.current?.signal;
    if (
      !handoff ||
      submittingRef.current ||
      outcomes.current.has(handoffId) ||
      codeAttempted.current ||
      !signal ||
      signal.aborted ||
      !canSubmit
    )
      return;
    submittingRef.current = true;
    setAttempted(true);
    setSubmitting(true);
    setError(undefined);
    const codeViewerUrl = enteringCode ? resolve(handoffId) : undefined;
    if (codeViewerUrl) codeAttempted.current = true;
    const submission = codeViewerUrl ? new AbortController() : undefined;
    const abortSubmission = () => submission?.abort();
    const timeout = submission
      ? setTimeout(abortSubmission, OTP_SUBMISSION_TIMEOUT_MS)
      : undefined;
    if (submission)
      signal.addEventListener('abort', abortSubmission, { once: true });
    try {
      const result = await submitBrowserCredentials(
        handoff,
        {
          values: choice?.mode === 'use' ? undefined : values,
          submit: false,
          ...(vaultAuth ? { grant: vaultAuth.grant } : {}),
          ...(choice?.mode === 'use'
            ? { use: choice.record, allowAutomatic: false }
            : {}),
          ...(vaultEligible && choice?.mode !== 'use'
            ? {
                save: {
                  permission: 'ask',
                  ...(saveLabel ? { label: saveLabel } : {}),
                  ...(choice?.mode === 'update'
                    ? { update: choice.record }
                    : {}),
                },
              }
            : {}),
        },
        submission?.signal ?? signal
      );
      if (signal.aborted) return;
      if (codeViewerUrl) {
        settleCodeEntry(codeViewerUrl, 'used');
        return;
      }
      setValues({});
      setHandoff(undefined);
      // The service reports this step to the agent, which inspects the page.
      outcomes.current.set(handoffId, 'completed');
      const viewerUrl = resolve(handoffId);
      if (viewerUrl) await rememberSecureEntry(viewerUrl, 'used');
      if (result.saveStatus) setSaveStatus(result.saveStatus);
      setFilled(true);
      if (result.saveStatus !== 'failed') finishHandoff();
    } catch (nextError) {
      if (signal.aborted) return;
      setValues({});
      setLoading(false);
      if (codeViewerUrl) {
        let state: SecureEntryState | undefined;
        try {
          state = await readReceipt(codeViewerUrl, signal);
        } catch {
          // The failure below covers an unavailable receipt as well.
        }
        if (signal.aborted) return;
        if (state) {
          settleCodeEntry(codeViewerUrl, state);
          return;
        }
        logger.trackError(
          'Verification code submission could not be confirmed'
        );
        setError(
          `Could not confirm that your code was entered. ${OTP_RECOVERY}`
        );
      } else {
        setHandoff(undefined);
        setError(errorMessage(nextError));
      }
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abortSubmission);
      submittingRef.current = false;
      if (!signal.aborted) setSubmitting(false);
    }
  }, [
    handoff,
    values,
    handoffId,
    finishHandoff,
    resolve,
    vaultAuth,
    choice,
    vaultEligible,
    saveLabel,
    canSubmit,
    enteringCode,
    settleCodeEntry,
  ]);

  const reloadForm = useCallback(
    (openWhenMissing: boolean) => {
      const signal = requestController.current?.signal;
      if (!signal || signal.aborted) return;
      setLoading(true);
      void load(signal, openWhenMissing);
    },
    [load]
  );
  const retry = useCallback(() => reloadForm(true), [reloadForm]);
  const dismiss = useCallback(() => {
    requestController.current?.abort();
    onClose();
  }, [onClose]);
  const cancel = useCallback(async () => {
    if (submittingRef.current) return;
    if (outcomes.current.has(handoffId)) {
      dismiss();
      return;
    }
    const viewerUrl = resolve(handoffId);
    if (!viewerUrl) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await cancelBrowserCredentialHandoff(viewerUrl);
      outcomes.current.set(handoffId, 'canceled');
      if (activeHandoffs.current.has(handoffId)) dismiss();
    } catch {
      logger.trackError('Browser credential handoff cancellation failed');
      if (activeHandoffs.current.has(handoffId))
        setError('Could not cancel secure entry. Try again.');
    } finally {
      submittingRef.current = false;
      if (activeHandoffs.current.has(handoffId)) setSubmitting(false);
    }
  }, [dismiss, handoffId, resolve]);
  const closeBrowser = useCallback(() => {
    setLiveViewer(undefined);
    // Refresh after human navigation without reopening a dismissed viewer.
    reloadForm(false);
  }, [reloadForm]);

  const ContentScrollView = !isWeb
    ? ActionSheet.ScrollableContent
    : SettingsContentScrollView;
  return (
    <View
      {...(isWeb ? { flexShrink: 1, minHeight: 0 } : {})}
      backgroundColor="$background"
    >
      {liveViewer?.handoffId === handoffId ? (
        <BrowserViewerModal viewerUrl={liveViewer.url} onClose={closeBrowser} />
      ) : null}
      <ContentScrollView
        style={{
          flexGrow: 0,
          flexShrink: 1,
          ...(isWeb ? { flexBasis: 'auto' } : {}),
        }}
        paddingHorizontal="$xl"
        paddingTop={isWeb ? '$m' : '$l'}
        {...(isWeb ? { paddingBottom: '$xl' } : {})}
        keyboardShouldPersistTaps="handled"
      >
        <YStack
          gap="$2xl"
          maxWidth={640}
          width="100%"
          alignSelf="center"
          paddingHorizontal={!isWeb ? '$xl' : 0}
          paddingTop={!isWeb ? '$xl' : 0}
        >
          <YStack
            backgroundColor="$background"
            borderColor="$border"
            borderWidth={0}
            borderRadius="$l"
            padding={0}
            gap="$2xl"
          >
            {saveNotice ? (
              <Text color="$secondaryText">{saveNotice}</Text>
            ) : null}
            {loading ? (
              <Text color="$secondaryText">Finding the form…</Text>
            ) : filled ? (
              <>
                <Text size="$label/l" fontWeight="600">
                  Fields entered
                </Text>
                <Text color="$secondaryText">
                  Your information was sent directly to the browser. The bot
                  will check the page and continue.
                </Text>
                {error ? (
                  <Text color="$negativeActionText">{error}</Text>
                ) : null}
                <Button
                  preset="primary"
                  label="Return to conversation"
                  centered
                  onPress={finishHandoff}
                />
              </>
            ) : handoff && approvingSavedLogin ? (
              <>
                <Text size="$label/l" fontWeight="600">
                  Approve sign-in to {new URL(handoff.origin).hostname}?
                </Text>
                <Text color="$secondaryText">{handoff.origin}</Text>
                <Text>
                  Your bot is asking to use a saved login for this sign-in.
                </Text>
                {!vaultEligible ? (
                  <Text color="$negativeActionText">
                    This page cannot use a saved login. Cancel and ask your bot
                    to open the sign-in page.
                  </Text>
                ) : vaultError ? (
                  <YStack gap="$m">
                    <Text color="$negativeActionText">{vaultError}</Text>
                    <Button
                      preset="secondary"
                      label="Try again"
                      onPress={retry}
                    />
                  </YStack>
                ) : !vaultAuth ? (
                  <Text color="$secondaryText">Loading saved login…</Text>
                ) : (
                  <YStack gap="$m">
                    {vaultAuth.accounts
                      .filter(
                        (account) =>
                          !loginApproval?.record ||
                          account.id === loginApproval.record.id
                      )
                      .map((account) => (
                        <YStack key={account.id} gap="$s">
                          {vaultAuth.accounts.length === 1 ||
                          loginApproval?.record ? (
                            <Text size="$label/l" fontWeight="600">
                              {account.label}
                            </Text>
                          ) : (
                            <Button
                              preset="secondary"
                              label={`${choice?.record.id === account.id ? 'Selected: ' : ''}${account.label}`}
                              disabled={submitting}
                              onPress={() =>
                                setChoice({
                                  mode: 'use',
                                  record: {
                                    id: account.id,
                                    revision: account.revision,
                                  },
                                })
                              }
                            />
                          )}
                          {account.username ? (
                            <Text>{account.username}</Text>
                          ) : null}
                        </YStack>
                      ))}
                    <Text color="$secondaryText">
                      Your password stays hidden. Approval allows this sign-in
                      only.
                    </Text>
                  </YStack>
                )}
                {error ? (
                  <Text color="$negativeActionText">{error}</Text>
                ) : null}
                <Button
                  preset="primary"
                  label="Approve and fill"
                  centered
                  loading={submitting}
                  disabled={submitting || !canSubmit}
                  onPress={fillFields}
                />
                <Button
                  preset="secondary"
                  label="Cancel"
                  centered
                  disabled={submitting}
                  onPress={cancel}
                />
              </>
            ) : handoff && !(enteringCode && attempted && error) ? (
              <>
                <YStack gap="$xl">
                  <XStack alignItems="center" gap="$l">
                    <View
                      width={40}
                      height={40}
                      borderRadius="$l"
                      backgroundColor="$primaryText"
                      alignItems="center"
                      justifyContent="center"
                    >
                      <Icon type="Lock" size="$m" color="$background" />
                    </View>
                    <YStack flex={1} minWidth={0} gap="$m">
                      <Text size="$label/m" color="$secondaryText">
                        {handoff.kind === 'login'
                          ? 'Secure Vault'
                          : 'Secure entry'}
                      </Text>
                      <Text size="$label/3xl">
                        {new URL(handoff.origin).hostname.replace(/^www\./, '')}
                      </Text>
                    </YStack>
                  </XStack>
                  <Text size="$label/l" color="$secondaryText">
                    {handoff.kind === 'login'
                      ? "Your login gets sent directly to the browser. It's never visible to Sato."
                      : 'Your details go directly to the browser and stay out of chat.'}
                  </Text>
                  {handoff.kind === 'details' ? (
                    <Text size="$label/l" color="$secondaryText">
                      Filling these fields does not submit a payment or place an
                      order.
                    </Text>
                  ) : null}
                </YStack>
                {vaultEligible && !vaultAuth && !vaultError ? (
                  <Text color="$secondaryText">Loading saved logins…</Text>
                ) : null}
                {vaultAuth?.accounts.length ? (
                  <YStack gap="$s">
                    {enteringNewLogin ? (
                      <Button
                        preset="secondary"
                        label={
                          vaultAuth.accounts.length === 1
                            ? 'Use saved login'
                            : 'Choose saved login'
                        }
                        disabled={submitting}
                        onPress={() => {
                          setEnteringNewLogin(false);
                          const account =
                            vaultAuth.accounts.length === 1
                              ? vaultAuth.accounts[0]
                              : undefined;
                          setChoice(
                            account
                              ? {
                                  mode: 'use',
                                  record: {
                                    id: account.id,
                                    revision: account.revision,
                                  },
                                }
                              : undefined
                          );
                          setValues({});
                        }}
                      />
                    ) : (
                      <>
                        <Text>
                          {vaultAuth.accounts.length === 1
                            ? 'Saved login'
                            : 'Choose a saved login'}
                        </Text>
                        {vaultAuth.accounts.map((account) => (
                          <YStack key={account.id} gap="$s">
                            {vaultAuth.accounts.length === 1 ? (
                              <Text>{account.username || account.label}</Text>
                            ) : (
                              <Button
                                preset="secondary"
                                label={`${choice?.record.id === account.id ? 'Selected: ' : ''}${account.username || account.label}`}
                                disabled={submitting}
                                onPress={() => {
                                  setChoice({
                                    mode: 'use',
                                    record: {
                                      id: account.id,
                                      revision: account.revision,
                                    },
                                  });
                                  setValues({});
                                }}
                              />
                            )}
                            {choice?.record.id === account.id ? (
                              <Button
                                preset="secondary"
                                label={
                                  choice.mode === 'update'
                                    ? 'Use saved login'
                                    : `Update ${account.label}`
                                }
                                disabled={submitting}
                                onPress={() => {
                                  setChoice({
                                    mode:
                                      choice.mode === 'update'
                                        ? 'use'
                                        : 'update',
                                    record: {
                                      id: account.id,
                                      revision: account.revision,
                                    },
                                  });
                                  setValues({});
                                }}
                              />
                            ) : null}
                          </YStack>
                        ))}
                        <Button
                          preset="secondary"
                          label="Enter a new login"
                          disabled={submitting}
                          onPress={() => {
                            setEnteringNewLogin(true);
                            setChoice(undefined);
                            setValues({});
                          }}
                        />
                      </>
                    )}
                  </YStack>
                ) : null}
                {vaultError ? (
                  <YStack gap="$m">
                    <Text color="$negativeActionText">{vaultError}</Text>
                    <Button
                      preset="secondary"
                      label="Try again"
                      onPress={retry}
                    />
                  </YStack>
                ) : null}
                {!vaultEligible ||
                (vaultAuth &&
                  (!vaultAuth.accounts.length ||
                    enteringNewLogin ||
                    choice?.mode === 'update')) ? (
                  <BrowserSecureFields
                    fields={handoff.fields}
                    formId={handoff.formId}
                    values={values}
                    disabled={submitting}
                    showSections={handoff.kind === 'details'}
                    onChange={(id, value) =>
                      setValues((current) => ({ ...current, [id]: value }))
                    }
                    onSubmit={() => void fillFields()}
                  />
                ) : null}
                {vaultEligible ? (
                  <Text color="$secondaryText">
                    {choice?.mode === 'use'
                      ? 'Approval allows this sign-in only.'
                      : 'This login will be saved. Your bot must ask before using it to sign in again.'}
                  </Text>
                ) : null}
                {error ? (
                  <Text color="$negativeActionText">{error}</Text>
                ) : null}
                <Button
                  role="button"
                  tabIndex={submitting || !canSubmit ? -1 : 0}
                  onKeyDown={
                    isWeb
                      ? // React DOM's keyboard event carries `key`; React
                        // Native's own key event does not.
                        (event: KeyDownEvent & { key?: string }) => {
                          if (
                            !submitting &&
                            canSubmit &&
                            (event.key === 'Enter' || event.key === ' ')
                          ) {
                            event.preventDefault();
                            void fillFields();
                          }
                        }
                      : undefined
                  }
                  accessibilityRole="button"
                  focusable
                  preset="primary"
                  size="large"
                  label={
                    choice?.mode === 'use'
                      ? 'Approve and fill'
                      : vaultEligible
                        ? 'Save and continue'
                        : enteringCode && submitting
                          ? 'Submitting…'
                          : 'Continue'
                  }
                  centered
                  loading={submitting}
                  disabled={submitting || !canSubmit}
                  onPress={fillFields}
                />
                {choice?.mode === 'use' ? (
                  <Button
                    preset="secondary"
                    label="Deny"
                    disabled={submitting}
                    onPress={cancel}
                  />
                ) : null}
              </>
            ) : (
              <>
                <Text
                  color={
                    terminalState || (noSecureForm && !error)
                      ? '$secondaryText'
                      : '$negativeActionText'
                  }
                >
                  {terminalState
                    ? [secureEntryMessages[terminalState], error]
                        .filter(Boolean)
                        .join(' ')
                    : (error ??
                      (noSecureForm
                        ? 'No secure form is available. Ask your bot for a new form.'
                        : 'Could not find a supported browser form.'))}
                </Text>
                <Button
                  preset="secondary"
                  label={
                    attempted || ended
                      ? 'Return to conversation'
                      : noSecureForm
                        ? 'Check for secure form'
                        : 'Try again'
                  }
                  centered
                  onPress={attempted || ended ? dismiss : retry}
                />
              </>
            )}
          </YStack>
        </YStack>
      </ContentScrollView>
    </View>
  );
}
