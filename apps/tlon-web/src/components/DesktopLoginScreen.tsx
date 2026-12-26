import { ACCESS_CODE_REGEX } from '@tloncorp/app/constants';
import { resetDb } from '@tloncorp/app/lib/desktopDb';
import { Button, Field, Text, TextInput, View, YStack } from '@tloncorp/app/ui';
import { transformShipURL } from '@tloncorp/app/utils/string';
import { AnalyticsEvent, createDevLogger } from '@tloncorp/shared';
import { clearSessionStorageItems } from '@tloncorp/shared/db';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { DesktopAccount, loginToShip } from '../desktop';

const logger = createDevLogger('desktop login', false);

interface DesktopLoginScreenProps {
  onLoginSuccess: (account: DesktopAccount) => void;
}

type FormData = {
  shipUrl: string;
  accessCode: string;
};

export const DesktopLoginScreen = ({
  onLoginSuccess,
}: DesktopLoginScreenProps) => {
  const [remoteError, setRemoteError] = useState<string | undefined>();
  const [codeVisible, setCodeVisible] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors, isValid, isSubmitting },
    trigger,
  } = useForm<FormData>({
    defaultValues: {
      shipUrl: '',
      accessCode: '',
    },
  });

  const onSubmit = async ({ shipUrl, accessCode }: FormData) => {
    setRemoteError(undefined);
    const start = Date.now();
    logger.trackEvent('Desktop login started');
    try {
      // A missing credential can leave the previous account's cache behind.
      // Clear it before the new session can be restored on restart.
      await clearSessionStorageItems();
      await resetDb();
      const account = await loginToShip(
        transformShipURL(shipUrl),
        accessCode.trim()
      );
      logger.trackEvent(AnalyticsEvent.NodeAuthSaved, {
        duration: Date.now() - start,
      });
      onLoginSuccess(account);
    } catch (error) {
      logger.trackError('Desktop login failed', {
        error,
        duration: Date.now() - start,
      });
      setRemoteError(
        typeof error === 'string'
          ? error
          : 'Could not prepare the local database. Try again.'
      );
    }
  };

  return (
    <View
      height="100%"
      width="100%"
      justifyContent="center"
      alignItems="center"
      backgroundColor="$secondaryBackground"
    >
      <View
        backgroundColor="$background"
        padding="$xl"
        borderRadius="$l"
        width={400}
        borderWidth={1}
        borderColor="$border"
      >
        <YStack gap="$m" width="100%">
          <Text fontSize="$l" color="$primaryText" textAlign="center">
            Connect to Your Ship
          </Text>

          <Text fontSize="$m" color="$primaryText" textAlign="center">
            Connect a self-hosted ship by entering its URL and access code.
          </Text>

          {remoteError ? (
            <Text fontSize="$m" color="$negativeActionText" textAlign="center">
              {remoteError}
            </Text>
          ) : null}

          <YStack gap="$xl" paddingVertical="$xl">
            <Controller
              control={control}
              name="shipUrl"
              rules={{
                required: 'Please enter a valid URL.',
                pattern: {
                  value:
                    /^(https?:\/\/)?(localhost|(\d{1,3}\.){3}\d{1,3}|[\w.-]+\.[a-z]{2,})(:\d+)?\/?$/i,
                  message: 'Please enter a valid URL.',
                },
              }}
              render={({ field: { onChange, onBlur, value } }) => (
                <Field label="Ship URL" error={errors.shipUrl?.message}>
                  <TextInput
                    placeholder="https://sampel-palnet.arvo.network"
                    onBlur={() => {
                      onBlur();
                      trigger('shipUrl');
                    }}
                    onChangeText={onChange}
                    value={value}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </Field>
              )}
            />

            <Controller
              control={control}
              name="accessCode"
              rules={{
                required: 'Please enter a valid access code.',
                pattern: {
                  value: ACCESS_CODE_REGEX,
                  message: 'Please enter a valid access code.',
                },
              }}
              render={({ field: { onChange, onBlur, value } }) => (
                <Field label="Access Code" error={errors.accessCode?.message}>
                  <TextInput
                    placeholder="xxxxxx-xxxxxx-xxxxxx-xxxxxx"
                    onBlur={() => {
                      onBlur();
                      trigger('accessCode');
                    }}
                    onChangeText={onChange}
                    value={value}
                    secureTextEntry={!codeVisible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    rightControls={
                      <TextInput.InnerButton
                        label={codeVisible ? 'Hide' : 'Show'}
                        onPress={() => setCodeVisible(!codeVisible)}
                      />
                    }
                  />
                </Field>
              )}
            />
          </YStack>

          <Button
            label="Connect"
            onPress={() => handleSubmit(onSubmit)()}
            disabled={!isValid || isSubmitting}
            width="100%"
          />

          <Text fontSize="$s" color="$tertiaryText" textAlign="center">
            By logging in you agree to Tlon&apos;s Terms of Service
          </Text>
        </YStack>
      </View>
    </View>
  );
};
