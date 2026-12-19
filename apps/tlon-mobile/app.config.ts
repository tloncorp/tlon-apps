import 'dotenv/config';
import type { ConfigContext, ExpoConfig } from 'expo/config';

declare const process: {
  env: Record<string, string | undefined>;
};

const projectId = '617bb643-5bf6-4c40-8af6-c6e9dd7e3bd0';
const isPreview = process.env.APP_VARIANT === 'preview';
const buildGitHash = process.env.EAS_BUILD_GIT_COMMIT_HASH || 'development';
const appScheme = isPreview ? 'io.tlon.groups.preview' : 'io.tlon.groups';
const branchDomain = isPreview
  ? process.env.BRANCH_DOMAIN_TEST
  : process.env.BRANCH_DOMAIN_PROD;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  owner: 'tlon',
  slug: 'groups',
  name: isPreview ? 'Sato - Preview' : 'Sato',
  assetBundlePatterns: ['**/*'],
  userInterfaceStyle: 'automatic',
  scheme: appScheme,
  runtimeVersion: {
    policy: 'fingerprint',
  },
  buildCacheProvider:
    process.env.TLON_EAS_CACHE_DISABLED === '1' ? undefined : 'eas',
  experiments: {
    reactCompiler: true,
  },
  extra: {
    eas: {
      projectId,
    },
    postHogApiKey: isPreview
      ? process.env.POST_HOG_API_KEY_TEST
      : process.env.POST_HOG_API_KEY_PROD,
    postHogInDev: process.env.POST_HOG_IN_DEV,
    sentryDsn: process.env.SENTRY_DSN,
    appVariant: process.env.APP_VARIANT || 'production',
    notifyProvider: process.env.NOTIFY_PROVIDER,
    notifyService: process.env.NOTIFY_SERVICE,
    inviteProvider: process.env.INVITE_PROVIDER,
    apiUrl: process.env.API_URL,
    browserServiceEndpoint: process.env.BROWSER_SERVICE_ENDPOINT,
    apiAuthUsername: process.env.API_AUTH_USERNAME,
    apiAuthPassword: process.env.API_AUTH_PASSWORD,
    shipUrlPattern: process.env.SHIP_URL_PATTERN,
    defaultLure: process.env.DEFAULT_LURE,
    defaultPriorityToken: process.env.DEFAULT_PRIORITY_TOKEN,
    defaultTlonLoginEmail: process.env.DEFAULT_TLON_LOGIN_EMAIL,
    defaultTlonLoginPassword: process.env.DEFAULT_TLON_LOGIN_PASSWORD,
    defaultInviteLinkUrl: process.env.DEFAULT_INVITE_LINK_URL,
    defaultShipLoginUrl: process.env.DEFAULT_SHIP_LOGIN_URL,
    defaultShipLoginAccessCode: process.env.DEFAULT_SHIP_LOGIN_ACCESS_CODE,
    defaultOnboardingPassword: process.env.ONBOARDING_DEFAULT_PASSWORD,
    defaultOnboardingTlonEmail: process.env.ONBOARDING_DEFAULT_TLON_EMAIL,
    defaultOnboardingNickname: process.env.ONBOARDING_DEFAULT_NICKNAME,
    defaultOnboardingPhoneNumber: process.env.ONBOARDING_DEFAULT_PHONE_NUMBER,
    recaptchaSiteKeyAndroid: process.env.RECAPTCHA_SITE_KEY_ANDROID,
    recaptchaSiteKeyIOS: process.env.RECAPTCHA_SITE_KEY_IOS,
    recaptchaSiteKeyIOSTest: process.env.RECAPTCHA_SITE_KEY_IOS_TEST,
    recaptchaSiteKeyAndroidTest: process.env.RECAPTCHA_SITE_KEY_ANDROID_TEST,
    enabledLoggers: process.env.ENABLED_LOGGERS,
    ignoreCosmos: process.env.IGNORE_COSMOS,
    TlonEmployeeGroup: process.env.TLON_EMPLOYEE_GROUP,
    branchKey: process.env.BRANCH_KEY_PROD,
    branchDomain,
    inviteServiceEndpoint: process.env.INVITE_SERVICE_ENDPOINT,
    inviteServiceIsDev: process.env.INVITE_SERVICE_IS_DEV,
    gitHash: buildGitHash ? buildGitHash.substring(0, 7) : 'dev',
    automatedTest: process.env.AUTOMATED_TEST,
    forceSplashSequence: process.env.FORCE_SPLASH_SEQUENCE,
    agentShipOverride: process.env.AGENT_SHIP_OVERRIDE,
    nativeBots: process.env.NATIVE_BOTS,
  },
  ios: {
    // demo builds triggered by GitHub require this to be explicitly set rather than handled
    // elsewhere
    bundleIdentifier: ['demo', 'e2e'].includes(process.env.EAS_BUILD_PROFILE!)
      ? 'io.tlon.groups'
      : undefined,
    config: {
      usesNonExemptEncryption: false,
    },
  },
  android: {
    package: appScheme,
    blockedPermissions: [
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    ],
  },
  plugins: [
    'expo-asset',
    'expo-localization',
    'expo-secure-store',
    [
      'expo-share-intent',
      {
        iosActivationRules: {
          NSExtensionActivationSupportsText: true,
          NSExtensionActivationSupportsWebURLWithMaxCount: 1,
          NSExtensionActivationSupportsWebPageWithMaxCount: 1,
          NSExtensionActivationSupportsImageWithMaxCount: 1,
          NSExtensionActivationSupportsMovieWithMaxCount: 1,
          NSExtensionActivationSupportsFileWithMaxCount: 1,
        },
        androidIntentFilters: ['text/*', 'image/*', 'video/*', '*/*'],
      },
    ],
    '@react-native-firebase/app',
    '@react-native-firebase/crashlytics',
    '@sentry/react-native',
    'expo-background-task',
    'expo-mail-composer',
    [
      'expo-image-picker',
      {
        photosPermission:
          'The app accesses your photos to allow you to upload images.',
        cameraPermission:
          'The app accesses your camera to allow you to take photos.',
        microphonePermission:
          'The app accesses your microphone to allow you to record audio.',
      },
    ],
    [
      'expo-contacts',
      {
        contactsPermission:
          'Sato uses your contacts to help you find people you know who are already on the network and to invite others via SMS or email. Your contacts are never uploaded — only anonymous, hashed identifiers are sent to our server for matching.',
      },
    ],
    'expo-audio',
  ],
  updates: {
    url: `https://u.expo.dev/${projectId}`,
  },
});
