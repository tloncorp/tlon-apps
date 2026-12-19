import type { BotConnectionRequest, BotConnectionStatus } from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import { type BotConnection, useBotConnection } from '@tloncorp/shared/store';
import { Button, Text } from '@tloncorp/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { YStack } from 'tamagui';

import { TextInput } from '../../../ui/components/Form';
import { SettingsSection } from '../../../ui/components/SettingsSection';
import { openOAuthUrl } from '../openOAuthUrl';

const logger = createDevLogger('PlanetBotConnection', false);
const devicePages = {
  'openai-device': 'https://auth.openai.com/codex/device',
  'xai-device': 'https://accounts.x.ai/oauth2/device',
};

// The editor mounts a fresh form per owner and provider. Only a random
// request id, never the key or the setup token, survives into polling.
export function PlanetProviderConnect({
  owner,
  provider,
}: {
  owner: string;
  provider: BotConnectionRequest['provider'];
}) {
  const { start, check } = useBotConnection(owner, provider);
  const [secret, setSecret] = useState('');
  const [pending, setPending] = useState<BotConnection>();
  const [flow, setFlow] = useState<BotConnectionStatus>();
  const [error, setError] = useState<string>();
  const [starting, setStarting] = useState(false);
  const sent = useRef(false);
  const claude = provider === 'claude-code' || provider === 'anthropic-device';
  const device =
    provider === 'openai-device' || provider === 'xai-device'
      ? devicePages[provider]
      : undefined;
  const value = secret.trim();
  const invalid = claude || (!device && (!value || /\s/.test(value)));
  const failed = useCallback(() => {
    sent.current = false;
    setPending(undefined);
    setFlow(undefined);
    setError('Couldn’t connect. Check your sign-in details and try again.');
    logger.trackError('Provider connection failed', { provider });
  }, [provider]);

  useEffect(() => {
    if (!pending) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll(connection: BotConnection) {
      try {
        const status = await check(connection);
        if (!active) return;
        if (status.status === 'complete') {
          logger.trackEvent('Provider connected', { provider });
          setFlow(status);
          setPending(undefined);
          return;
        }
        if (
          status.status === 'error' ||
          (status.status === 'awaiting_browser' &&
            (!device || status.url !== device || !status.code))
        ) {
          failed();
          return;
        }
        setFlow(status);
        timer = setTimeout(() => void poll(connection), 2000);
      } catch {
        if (active) failed();
      }
    }
    void poll(pending);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pending, check, provider, device, failed]);

  const connect = async () => {
    if (sent.current || invalid) return;
    sent.current = true;
    setStarting(true);
    setError(undefined);
    setSecret('');
    logger.trackEvent('Provider connection started', { provider });
    try {
      setPending(await start(device ? undefined : value));
    } catch {
      failed();
    }
    setStarting(false);
  };
  const visit = async () => {
    if (!device || flow?.url !== device) return;
    try {
      setError(undefined);
      await openOAuthUrl(device, null);
    } catch {
      logger.trackError('Could not open sign-in page', { provider });
      setError('Couldn’t open the sign-in page. Try again.');
    }
  };
  const busy = starting || !!pending;
  if (claude) {
    return (
      <SettingsSection
        title="Connect Claude"
        variant="grouped"
        description="Claude Code handles sign-in on your Mac. Keep it running while you use this provider."
      >
        <YStack padding="$l" testID="PlanetProviderSetup">
          <Text size="$label/m" testID="PlanetClaudeInstructions">
            Open the demo’s Claude sign-in launcher on your Mac. After
            connecting, reopen this screen to select a model.
          </Text>
        </YStack>
      </SettingsSection>
    );
  }
  const field = 'API key';
  return (
    <SettingsSection
      title={device ? 'Account' : 'Add API key'}
      variant="grouped"
      description="This connection is saved on your planet. You can select it for other bots."
    >
      <YStack padding="$l" gap="$l" testID="PlanetProviderSetup">
        {device && flow?.status === 'awaiting_browser' ? (
          <>
            <Text size="$label/m">
              Enter this code on the provider’s sign-in page.
            </Text>
            <Text size="$label/2xl" fontFamily="$mono" selectable>
              {flow.code}
            </Text>
            <Button
              label="Open sign-in page"
              preset="primary"
              onPress={visit}
            />
          </>
        ) : flow?.status === 'complete' ? (
          <Text size="$label/m">
            Connected. Reopen the editor to refresh your models.
          </Text>
        ) : (
          <>
            {!device && !busy ? (
              <>
                <TextInput
                  testID="PlanetProviderSecret"
                  aria-label={field}
                  placeholder={field}
                  value={secret}
                  onChangeText={setSecret}
                  secureTextEntry
                  autoComplete="off"
                  autoCorrect={false}
                  autoCapitalize="none"
                  maxLength={8192}
                  onSubmitEditing={connect}
                />
              </>
            ) : null}
            <Button
              testID="ConnectPlanetProvider"
              preset="primary"
              disabled={invalid || busy}
              label={busy ? 'Connecting…' : device ? 'Sign in' : 'Connect'}
              onPress={connect}
            />
          </>
        )}
        {error && (
          <Text role="alert" size="$label/m" color="$negativeActionText">
            {error}
          </Text>
        )}
      </YStack>
    </SettingsSection>
  );
}
