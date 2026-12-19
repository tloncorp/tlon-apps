# Tlonbot in the app

Where your Tlonbot lives in the app and how to change it: the Bot tab, first-run setup, bot settings (name, models, API keys, subscriptions, connected services, permissions, channel rules), bot runs, approval cards, reply ratings and the Bot badge. The bot settings screens are in the phone app; desktop opens a web page instead.

## Where is my Tlonbot in the app?
<!-- src: packages/app/navigation/TopLevelTabNavigator.native.tsx, packages/app/hooks/useBotDmTab.ts, packages/app/navigation/desktop/TopLevelDrawer.tsx -->
<!-- covers: route:BotChat -->

Phone: the Bot tab is the first icon in the bottom bar. It shows your bot's avatar, or the bot's generated pattern if it has no avatar; a small flower shape stands in until the bot's profile loads. Tap it to open your private chat with your bot. A dot under the icon means the bot sent something you haven't read.
Desktop: in a wide window there is no Bot tab; your chat with the bot is a DM in the sidebar. A narrow window has the Bot tab.
Who: hosted accounts with a Tlonbot.
Notes: the app normally opens on the Bot tab. Without a hosted bot the tab is not there and the app opens on Workspaces.

## Why can't I leave the Bot tab right after signing up?
<!-- src: packages/app/navigation/topLevelTabs.ts, packages/app/hooks/useAgentGroupOnboardingLock.ts, packages/app/navigation/TopLevelTabNavigator.native.tsx, packages/shared/src/db/keyValue.ts, packages/app/features/top/useAgentOnboardingChannel.ts, packages/app/features/top/ChannelScreen.tsx, packages/app/ui/components/Channel/ChannelHeader.tsx -->

Phone: while your bot asks its first setup questions, the app keeps you in that chat. The Workspaces, Activity and Settings tabs can't be selected and going back does nothing. The lock lifts as soon as the bot accepts your answers, or about 30 seconds after the chat opens, whichever comes first.
Notes: if you close and reopen the app during the lock, it reopens in the same chat.

## What happens the first time I open the app with a Tlonbot?
<!-- src: packages/app/ui/components/Wayfinding/AgentOnboarding/AgentOnboardingSequence.tsx, packages/app/ui/components/Wayfinding/FirstRun/FirstRunSequence.tsx, packages/app/ui/components/Wayfinding/FirstRun/LiveFirstRunSequence.tsx, packages/app/ui/components/Wayfinding/FirstRun/firstRunCopy.ts, packages/app/ui/components/Wayfinding/FirstRun/FirstRunIntroScreen.tsx, packages/app/ui/components/Wayfinding/FirstRun/FirstRunDataScreen.tsx, packages/app/ui/components/Wayfinding/FirstRun/ConnectServicesScreen.tsx, packages/app/ui/components/Wayfinding/FirstRun/ChooseModelScreen.tsx, packages/app/ui/components/Wayfinding/FirstRun/StartWorkspaceScreen.tsx, packages/app/ui/components/Wayfinding/FirstRun/FirstRunSetupScreen.tsx, packages/app/ui/components/Wayfinding/MeetYourBot/MeetYourBotArt.tsx, packages/app/ui/components/Onboarding/SettingUpScreen.tsx, apps/tlon-mobile/src/App.main.tsx, packages/app/ui/components/Wayfinding/botName.ts, packages/app/features/top/useAgentOnboardingFirstEntry.ts -->

Phone: after signup, five short screens open while your bot sets up. Tap `Next` through `Meet your Sato` and `Yours to keep`. On `You choose the model`, keep the built-in model with `Use built-in`, or sign in to a subscription or add your own API key. On `Connect your services`, tap `Connect` beside a service, then `Continue` (`Continue without connecting` until one is connected). On `Bring your friends`, tap `Invite friends` or `Skip for now`. Then the setup screen opens your private chat with your bot once setup is ready.
Desktop: this runs in the phone app only.
Who: hosted accounts with a Tlonbot.
Notes: the app doesn't ask you to name the bot or pick an avatar. With a nickname, the bot takes your name, as "<your nickname>'s Sato 🌱". If setup isn't done when you reach the end, the screen says `Getting your Sato ready…` and the chat opens when it's ready. After about two minutes the chat opens as soon as you tap, and setup finishes in the background.

## Set up my bot step by step (name, avatar, model)
<!-- src: packages/app/ui/components/Wayfinding/SplashSequence.tsx, packages/app/ui/components/Wayfinding/botProviderOptions.ts, apps/tlon-mobile/src/components/TlonbotRevivalPromptSheet.tsx, apps/tlon-mobile/src/App.main.tsx, packages/app/hooks/useShowWebSplashModal.ts -->

Phone: tap `Configure now`. Type a name (50 characters at most) and tap `Next`. Tap `Upload photo` for an avatar, or `Skip`. Then pick what powers the bot: the included model, or a provider marked `Requires API key`. For a key provider, paste the key, tap `Next`, choose a model and tap `Save`.
Desktop: this runs in the phone app only.
Who: only after tapping `Begin Setup` on the `Ready for Sato?` prompt, or when the first-run setup can't start at all.
Notes: the included model needs no key and skips the model step. In the signup fallback the screens start with `Let's get started`, and the list can also offer `ChatGPT subscription`. To connect a Claude or Grok subscription, use bot settings later.

## What is the "Ready for Sato?" prompt?
<!-- src: apps/tlon-mobile/src/components/TlonbotRevivalPromptSheet.tsx, packages/app/ui/components/Wayfinding/TlonBotSetupPaneView.tsx, packages/app/ui/components/Wayfinding/SplashSequence.tsx, packages/app/ui/components/Onboarding/SettingUpScreen.tsx -->

Phone: a sheet titled `Ready for Sato?` slides up when you open the app. Tap `Begin Setup` to name your bot, give it an avatar and choose a model. Then a `Setting up your Sato` screen shows while the bot is prepared. It says you can leave the app and you'll get a notification when the bot is ready. Tap `Not now` to skip.
Who: hosted accounts that Tlon has marked as ready for a bot and that don't have one yet. Phone app only.
Notes: after `Not now` the prompt stays away until the app is restarted. The waiting screen has `Log out` at the top left.

## Open my bot's settings
<!-- src: packages/app/features/settings/SettingsScreen.tsx, packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx, packages/app/utils/botSettings.ts, packages/app/navigation/desktop/SettingsNavigator.tsx, packages/app/ui/components/BotSystemPrompts.tsx -->
<!-- covers: route:BotSettings -->

Phone: open the Settings tab (the gear). Your bot's rows come right after `Your profile`: the bot's own name (under `Bot profile`), then `Models`, `Connections`, `Secure Vault`, `Permissions`, `Scheduled tasks` (when your node can show them) and `Advanced`. Or open the Bot tab, tap the bot's name at the top, and tap `Bot settings` on its profile.
Desktop: click the gear icon in the left rail, then `Bot Settings`. That opens Tlon's bot settings page (tlon.network/tlonbot) in a new browser tab. Desktop Settings also lists `Scheduled tasks` and `Prompt files`, and your bot's profile has a `Prompt files` link; the other bot settings screens in this file are in the phone app only.
Who: hosted accounts with a Tlonbot.
Notes: on a self-hosted node there are no bot rows in Settings.

## Is my bot online?
<!-- src: packages/app/features/settings/bot/BotSettingsUI.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/BotBadge.tsx, packages/app/ui/components/UserProfileScreenView.tsx -->

Phone: the Settings tab has no online badge for your bot. Its card shows the bot's name with `Bot profile` under it. To see whether it is running, open the Bot tab, tap the bot's name, and look for the `Bot` badge beside it: `Bot · Offline` means the bot has reported that it is not running.
Desktop: open your DM with the bot and click its name at the top. Its profile shows the same badge.
Who: hosted accounts with a Tlonbot.
Notes: while the bot is starting, the `Default model`, `Fallback models` and `Zero data retention` rows stay greyed out until your settings have loaded. Once they have, the bot's card shows `Sato is starting. Settings may take a moment to become editable.` for as long as the bot is still starting.

## Save changes to bot settings
<!-- src: packages/app/features/settings/bot/BotSettingsUI.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/features/settings/bot/useBotSettingsDraft.ts, packages/app/features/settings/bot/botSettingsDraftHelpers.ts, packages/app/features/settings/BotSettingsScreen.tsx, packages/app/features/settings/BotIdentitySettingsScreen.tsx, packages/app/ui/components/SettingsList/SettingsSectionsView.tsx -->

Phone: changes to the bot's name, models, permissions and channel rules are not saved as you make them. Each changed row gets a `Pending` badge, and a bar appears at the bottom with `Discard` and a button such as "Apply 2 Changes". Tap it, then `Apply & restart` on the `Restart gateway?` prompt.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot.
Notes: the prompt says the bot restarts and will be offline for about 20 seconds. The bar shows on the Settings tab, the `Bot settings` screen, and the `Models`, `Permissions` and `Identity` screens, so go back to one of those to apply. API keys, subscriptions and connected services save straight away. A failure shows in red above the buttons.

## Change my bot's name
<!-- src: packages/app/features/settings/BotIdentitySettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->
<!-- covers: route:BotIdentitySettings -->

Phone: on the Settings tab, tap your bot's name row (under `Bot profile`), which opens `Identity`. Type the new name in the `Nickname` box and tap done on the keyboard. Then apply the change with the button at the bottom.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the name must be shorter than 64 characters. This screen has the name and nothing else: bot settings have no control for the bot's avatar, bio or status. Your own name is set separately, under `Your profile`.

## Change the AI model my bot uses
<!-- src: packages/app/features/settings/BotModelSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/features/settings/bot/modelPicker.ts, packages/app/features/settings/bot/constants.ts, packages/app/features/settings/bot/helpers.ts, packages/app/features/settings/bot/useBotSettingsData.ts, packages/app/ui/components/SettingsScreenView.tsx -->
<!-- covers: route:BotModelSettings, route:BotModels -->

Phone: on the Settings tab, tap your bot's `Models` row, then `Default model`. The picker has one section per provider. Search or scroll, tap a model, and the picker closes; then apply. Tlon's own models sit under `Included with Sato`.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the picker only lists the included Tlon models, plus any provider with a saved API key or a connected subscription. A long provider list shows its first five models, with a "See all" row below them; once opened it shows up to 50, so use `Search models` to find the rest. Some models show a price, and some carry a `Recommended` tag.

## Set fallback models
<!-- src: packages/app/features/settings/BotModelSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap your bot's `Models` row, then `Fallback models`. Under `Available models`, tap each model you want. It gets a checkmark and joins the numbered `Fallback chain` at the top. To take one off, tap its row in the chain, which reads `Remove`. Tap `Done`, then apply.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: if the default model fails, the bot tries these in order. The order is the order you added them; you can't drag to reorder. On the included Basic model with none chosen, the row reads `Managed by Tlon`.

## Turn zero data retention on or off
<!-- src: packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/features/settings/BotModelSettingsScreen.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap your bot's `Models` row, then use the `Zero data retention` switch under `Default model` and `Fallback models`, then apply.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot. The switch only shows while the default model is the included Basic model with a model chosen.
Notes: it is on by default, but the owner may run without it. The app describes it as `Zero data retention avoids model providers that retain data. It may use your included credits faster.` Requests still reach a model provider, just one that keeps nothing. Picking Basic again turns it back on unless Basic was already saved with it off. With OpenRouter, the Models screen shows a `Zero data retention` row reading On or Off; tapping it opens the picker, where the same switch sits at the top of the OpenRouter section and narrows the list to models tagged `ZDR`; switch it off to see the rest. It doesn't cover subscriptions, other providers' keys or a per-channel model.

## Add an API key for a model provider
<!-- src: packages/app/features/settings/BotProviderListSettingsScreen.tsx, packages/app/features/settings/BotApiKeySettingsScreen.tsx, packages/app/features/settings/bot/constants.ts, packages/app/features/settings/bot/helpers.ts, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->
<!-- covers: route:BotProviderListSettings, route:BotApiKeySettings -->

Phone: on the Settings tab, tap your bot's `Models` row, then `API keys`, then the provider: `Anthropic`, `OpenAI`, `OpenRouter` or `xAI (Grok)`. Paste the key into `API key` and tap `Save` at the top right.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the key saves straight away, and that provider then appears when you choose a model. The `Show key` switch shows what you typed. Afterwards only the last four characters are shown. Keys in the wrong shape are refused: OpenAI keys start with "sk-", OpenRouter with "sk-or-", Anthropic with "sk-ant-" or "anthropic-".

## Replace or remove an API key
<!-- src: packages/app/features/settings/BotApiKeySettingsScreen.tsx, packages/app/features/settings/BotProviderListSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap your bot's `Models` row, then `API keys`, then the provider. To replace the key, type the new one where it says `Enter replacement key` and tap `Save` at the top right. To remove it, tap `Remove key`, then `Remove`.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the confirmation says `Sato will stop using custom models from this provider.` Both changes are saved straight away, with no apply step. The full key is never shown again, only its last four characters.

## Connect my ChatGPT subscription
<!-- src: packages/app/features/settings/BotOpenAISubscriptionScreen.tsx, packages/app/ui/components/LLMSubscriptionAuthView.tsx, packages/app/features/settings/BotProviderListSettingsScreen.tsx, packages/app/features/settings/bot/constants.ts, packages/app/features/settings/bot/openAiSubscription.ts, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/BotModelSettingsScreen.tsx -->
<!-- covers: route:BotOpenAISubscription -->

Phone: on the Settings tab, tap your bot's `Models` row, then `Provider subscriptions`, then `ChatGPT`, then the connect button. A `One-time code` appears; tap it to copy. Tap the button that opens OpenAI's sign-in page, sign in and enter the code. Back in the app you'll see `Connected. Loading your models…`, and then the list of models opens. Pick one and apply. Opening `ChatGPT` again later shows its `Connected` status and a `Disconnect` row.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot. The rows are greyed out until your bot's settings have loaded.
Notes: if the code runs out you'll see `This connection attempt expired.` and `Try again`. A row reading `Unavailable` means the app couldn't check the subscription; open it and tap `Try again`.

## Connect a Claude or Grok subscription
<!-- src: packages/app/features/settings/BotOpenAISubscriptionScreen.tsx, packages/app/ui/components/LLMSubscriptionAuthView.tsx, packages/app/features/settings/BotProviderListSettingsScreen.tsx, packages/app/features/settings/bot/constants.ts, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/BotModelSettingsScreen.tsx -->

Phone: on the Settings tab, tap your bot's `Models` row, then `Provider subscriptions`, then `Claude` or `Grok`, then the connect button. Grok works like ChatGPT: copy the `One-time code` and enter it on the sign-in page. Claude is different: on a computer with Claude Code installed, run `claude setup-token`, paste the result into `Paste setup token` and tap `Connect`.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: once it connects, the list of models opens so you can pick one. Opening the subscription again later shows its `Connected` status.

## Disconnect a subscription
<!-- src: packages/app/features/settings/BotOpenAISubscriptionScreen.tsx, packages/app/features/settings/BotProviderListSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap your bot's `Models` row, then `Provider subscriptions`, then the one marked `Active`. Tap `Disconnect`, then `Disconnect` in the dialog.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the confirmation says `Sato will no longer be able to use models from this subscription.`
## Can I use an API key and a subscription for the same provider?
<!-- src: packages/app/features/settings/BotApiKeySettingsScreen.tsx, packages/app/features/settings/BotOpenAISubscriptionScreen.tsx, packages/app/features/settings/bot/openAiSubscription.ts, packages/app/features/settings/bot/constants.ts -->

Phone: no. For OpenAI, Anthropic and xAI the bot holds one or the other. If you connect a subscription while a key is saved, the app asks first; tap `Replace and connect` and the key is removed once the subscription connects. If you save a key while a subscription is connected, tap `Replace and save` and the subscription is disconnected.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot.
Notes: OpenRouter has no subscription option, only a key. Keys and subscriptions for different providers can sit side by side.

## Connect an outside service to my bot
<!-- src: packages/app/features/settings/BotMcpSettingsScreen.tsx, packages/app/ui/components/BotSettingsScreenView.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/lib/mcpProviders.ts, packages/app/features/settings/openOAuthUrl.ts, packages/app/ui/components/SettingsScreenView.tsx -->
<!-- covers: route:BotMcpSettings -->
<!-- absent: custom mcp, custom server -->

Phone: on the Settings tab, tap your bot's `Connections` row. On the `Connect services` screen, tap a service under `Available`. Your browser opens so you can sign in and approve access. Back in the app it sits under `Connected` with an `Active` value.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: Tlon sets which services are listed. You can't add your own server or paste a token; every service connects by signing in. There is no apply step. The refresh icon at the top right reloads the list. `Service connections are unavailable for this account.` means nothing can be connected right now.

## Disconnect a service from my bot
<!-- src: packages/app/features/settings/BotMcpSettingsScreen.tsx, packages/app/features/settings/botMcpSettingsHelpers.ts, packages/app/ui/components/BotSettingsScreenView.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap your bot's `Connections` row. On the `Connect services` screen, tap the service under `Connected`, then `Disconnect`.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: you'll see `Connection disconnected.` and the service moves back under `Available`. The bot can no longer use it.

## Choose who can DM my bot
<!-- src: packages/app/features/settings/BotPermissionsSettingsScreen.tsx, packages/app/features/settings/BotShipListSettingsScreen.tsx, packages/app/ui/components/ShipPickerSheet.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->
<!-- covers: route:BotPermissionsSettings, route:BotShipListSettings -->

Phone: on the Settings tab, tap `Permissions`, then `DM allowlist`. Tap the plus at the top right, then pick a contact or type any username. To take someone off, tap `Remove` beside their name. Go back to `Permissions` and apply.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the app says `Users on the allowlist can DM Sato directly.` Someone already on the list can't be picked a second time.

## Turn auto-discover channels on or off
<!-- src: packages/app/features/settings/BotPermissionsSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap `Permissions`. Under `Who can message Sato` is the switch `Auto-discover workspace channels`, described as `Index new channels you join`. Flip it, then apply.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.

## Let certain people always use my bot
<!-- src: packages/app/features/settings/BotPermissionsSettingsScreen.tsx, packages/app/features/settings/BotShipListSettingsScreen.tsx, packages/app/features/settings/BotChannelRuleSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap `Permissions`, then `Default authorized`. Tap the plus at the top right and pick a contact or type a username. Go back to `Permissions` and apply.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the app says `These users can always interact with Sato, regardless of per-channel rules.` When you switch the bot on in a new channel, that channel's allowed list starts as a copy of this one.

## Choose who can invite my bot to groups
<!-- src: packages/app/features/settings/BotPermissionsSettingsScreen.tsx, packages/app/features/settings/BotShipListSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: on the Settings tab, tap `Permissions`, then `Can invite to workspaces`. Tap the plus at the top right and pick a contact or type a username. Tap `Remove` beside that person to take them off. Go back to `Permissions` and apply.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: the app says `These users can invite Sato to workspaces.`

## Choose which channels my bot responds in
<!-- src: packages/app/features/settings/BotChannelRulesScreen.tsx, packages/app/features/settings/BotPermissionsSettingsScreen.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/SettingsScreenView.tsx -->
<!-- covers: route:BotChannelRulesSettings -->

Phone: on the Settings tab, tap `Permissions`, then `Per-channel rules`. The `Channel rules` screen lists your channels by group, each marked `Off`, `Open` or `Allowlist`. Search with `Filter by name`, or turn on `Enabled only` to see only channels where the bot is on. Tap a channel to change it, then go back to `Permissions` and apply.
Desktop: not in the desktop app. `Settings` → `Bot Settings` opens Tlon's bot settings web page instead.
Who: hosted accounts with a Tlonbot.
Notes: a group the bot is not in has a `Join workspace` row; tap it, then `Join` to confirm. `Paused` means the bot has left that group.

## Turn my bot on or off in one channel
<!-- src: packages/app/features/settings/BotChannelRuleSettingsScreen.tsx, packages/app/features/settings/BotChannelRulesScreen.tsx, packages/app/features/settings/BotPermissionsSettingsScreen.tsx, packages/app/ui/components/ShipPickerSheet.tsx -->
<!-- covers: route:BotChannelRuleSettings -->

Phone: on `Channel rules`, tap the channel and flip `Enable Sato here`. Under `Access mode` pick `Open` (`Anyone in the channel can chat`) or `Allowlist only` (`Authorized users only`). For an allowlist, tap `Add user…`, type a username such as ~sampel-palnet in the `Filter by nickname or @p` box, and tap that person when they appear; tap `Remove` beside a name to take it off. Go back, then apply from `Permissions`.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot.
Notes: a newly enabled channel starts as `Allowlist only`, holding a copy of the people you always allow. `Reset to defaults` puts it back to that. The switch stays off until the bot has joined the group.

## Use a different model in one channel
<!-- src: packages/app/features/settings/BotChannelRuleSettingsScreen.tsx, packages/app/features/settings/BotChannelRulesScreen.tsx, packages/app/features/settings/BotPermissionsSettingsScreen.tsx -->

Phone: on `Channel rules`, tap a channel where the bot is enabled. Under `Model`, tap `Custom model`, pick a provider, then search for and tap a model. `Default model` goes back to the bot's usual one. Go back, then apply from `Permissions`.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot that has a saved API key or a connected subscription. Without one the option is greyed out and reads `Add an API key in Bot settings to use a custom model here.`
Notes: in the channel list the row then shows the provider beside its access mode.

## Add my bot to a group from channel rules
<!-- src: packages/app/features/settings/BotChannelRulesScreen.tsx, packages/app/features/settings/BotChannelRuleSettingsScreen.tsx -->

Phone: on `Channel rules`, find the group and tap `Join workspace` beside its name, then `Join` to confirm. The button reads `Joining…` while it works. Once the bot is in, tap a channel and enable it.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot.
Notes: the confirmation says `This adds Sato to the workspace. After it joins, you can choose which channels it can respond in.` Until then a channel in that group reads `Join this workspace to enable Sato in this channel.` If joining fails you'll see a message such as `Failed to join this workspace.`

## Turn my bot off in every channel at once
<!-- src: packages/app/features/settings/BotChannelRulesScreen.tsx, packages/app/features/settings/BotPermissionsSettingsScreen.tsx -->

Phone: on `Channel rules`, turn on `Enabled only`, then tap `Disable all channels`. Go back to `Permissions` and apply.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot.
Notes: `Undo` puts the channels back if you tap it before leaving the screen. This only changes group channels; it does not change who can DM the bot.

## Why does a channel say Paused?
<!-- src: packages/app/features/settings/BotChannelRulesScreen.tsx, packages/app/features/settings/BotChannelRuleSettingsScreen.tsx -->

Phone: the bot has left that group. On `Channel rules` the group shows `Sato is no longer in this workspace` and its channels read `Paused`. Tap `Join workspace` to bring the bot back and resume the rules, or `Clear rules` to remove them, then apply.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot.
Notes: after `Clear rules` the button becomes `Undo` until you apply.

## Add, change, pause or delete a scheduled task for my bot
<!-- src: packages/app/features/automations/ScheduledTasksScreen.tsx, packages/app/features/automations/ScheduledTaskEditorScreen.tsx, packages/app/ui/components/RecurringTasks.tsx, packages/app/ui/components/scheduledTaskSections.ts, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/Channel/ChannelHeader.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/ui/components/formatAutomationSchedule.ts, packages/app/ui/components/automationTaskDraft.ts, packages/app/features/top/chatDetails.tsx, packages/app/navigation/desktop/SettingsNavigator.tsx, packages/app/ui/components/SettingsScreenView.tsx -->
<!-- covers: route:ScheduledTasks, route:ScheduledTaskEditor -->

Phone: on the Settings tab, tap your bot's `Scheduled tasks` row. It shows how many tasks there are. A group's or channel's info screen has its own `Scheduled tasks` row with a count, which opens the list for that group or channel. On your own bot's profile there is one too, and in your DM with the bot the clock icon in the chat header opens them. Tap the plus at the top right, or the `New task` row under the tasks, to make one, or tap a task to change it. In the editor, give it a `Name`, write what the bot should do under `Prompt`, then pick the time and days under `Schedule` and where it posts under `Posts to`. Tap `Create` at the top right to make a new task. For one you're changing, tap `Save`; the app then says `Saved`. For an existing task, the `Active` switch pauses or resumes it, and `Delete task` at the bottom removes it.
Desktop: click the gear in the left rail, then `Scheduled tasks`. The list and the editor work the same as on the phone.
Who: hosted accounts with a Tlonbot.
Notes: a paused task reads `Paused`, or `Paused for credits` when your credits are low. A list opened for one group or channel is headed `Posting to` that name. If the list says `Scheduled tasks unavailable`, your node needs an update. `Scheduled tasks not synced` means the bot hasn't shared its tasks yet; `Refresh` checks again.

## See a scheduled task's past runs
<!-- src: packages/app/features/automations/ScheduledTaskRunsScreen.tsx, packages/app/features/automations/ScheduledTaskRunScreen.tsx, packages/app/features/automations/ScheduledTaskEditorScreen.tsx, packages/app/features/automations/useTaskRuns.ts, packages/app/ui/components/TaskRunHistory.tsx, packages/app/ui/components/taskRuns.ts, packages/app/ui/components/scheduledTaskSections.ts -->
<!-- covers: route:ScheduledTaskRuns, route:ScheduledTaskRun -->

Phone: open a scheduled task (Settings tab, `Scheduled tasks`, then the task). Its `Run history` row shows the day and result of the last run, with a count. Tap it to list the runs, newest first; recent ones are dated `Today` or `Yesterday`. Tap a run to see what it did. Its title reads `Run`, or `Test run` for a test run.
Desktop: the same.
Who: hosted accounts with a Tlonbot.
Notes: `Run history` only appears once your node has the update that keeps a task's runs. A task with no runs yet reads `No runs yet` on that row. A run that hasn't reached your node yet shows `Run not found`, with a note that it may still arrive.

## Test a scheduled task
<!-- src: packages/app/features/automations/ScheduledTaskEditorScreen.tsx, packages/app/features/automations/ScheduledTaskRunsScreen.tsx, packages/app/features/automations/useTaskRuns.ts, packages/app/ui/components/scheduledTaskSections.ts, packages/app/ui/components/automationTaskDraft.ts, packages/app/ui/components/TaskRunHistory.tsx -->
<!-- covers: route:ScheduledTaskRuns -->

Phone: open a saved task and tap `Test run`, under `Run history` on its editor, or on the `Run history` screen. The row reads `Starting test run…` while the bot answers. The test's run then opens by itself.
Desktop: the same.
Who: hosted accounts with a Tlonbot.
Notes: the footer under the row says a test only reads: it changes nothing and leaves the schedule as it is. Save unsaved edits first; the row is greyed out until you do. It is also greyed out when credits are low, and for a task that runs in your bot's main session, which can't be tested on its own.

## Open my bot's Secure Vault
<!-- src: packages/app/features/settings/SecureVaultScreen.tsx, packages/app/features/settings/vault/SecureVaultView.tsx, packages/app/features/settings/vault/useSecureVault.ts, packages/app/features/settings/vault/useVaultLogins.ts, packages/app/features/settings/bot/BotSettingsSections.tsx -->
<!-- covers: route:SecureVault -->

Phone: on the Settings tab, tap your bot's `Secure Vault` row, under `Connections`. It lists your `Saved logins`. Tap a login to see its details, then tap `Remove login` and confirm `Remove login` to delete it.
Who: hosted accounts with a Tlonbot.
Notes: the screen says `Sato will use your vault logins when using the shared browser. Your approval is required each time it uses one.` With none saved it says `No saved logins`. A detail with nothing stored reads `Not stored`.

## Fill in a sign-in form for my bot's browser
<!-- src: packages/app/features/browser/BrowserCredentialHandoffScreen.tsx, packages/app/features/browser/BrowserCredentialHandoffSheet.tsx, packages/app/features/browser/BrowserCredentialHandoffProvider.tsx, packages/app/features/browser/browserHandoffTrust.ts, packages/app/hooks/useA2UINavigation.ts, packages/app/navigation/BasePathNavigator.tsx -->

Phone: when the bot's browser reaches a sign-in or details form, it sends a card in your DM with it. Tap the card's button to open `Secure browser form`, which slides up over the chat. Fill in the fields and tap `Continue`. The form then closes and returns you to the chat, and the bot checks the page from there. If you finish in the live browser instead, tap `Return to conversation`.
Who: only from a DM with your own bot.
Notes: the form says `Your details go directly to the browser and stay out of chat.` Filling in details does not submit a payment or place an order. A sign-in can also save the login for your bot; see "Let my bot use a saved login".

## Let my bot use a saved login
<!-- src: packages/app/features/browser/BrowserCredentialHandoffScreen.tsx, packages/app/features/browser/browserCredentialHandoff.ts, packages/app/hooks/useA2UINavigation.ts -->

Phone: on a sign-in form, the app says the login you enter will be saved for your bot. Later, when the form comes up with a saved login, it is listed under `Saved login` or `Choose a saved login`. Tap it to use it, or `Enter a new login` to type a different one. When your bot needs to use a saved login, its card in your DM opens `Approve sign-in`. Check the site, then tap `Approve and fill`, or `Cancel` to refuse.
Who: only from a DM with your own bot.
Notes: `Approval allows this sign-in only.` Your password stays hidden. If the saved login has been changed or deleted, the screen says so and you choose again.

## Approve a purchase my bot prepares in Link
<!-- src: packages/app/features/browser/BrowserWalletScreen.tsx, packages/app/features/browser/BrowserPayment.tsx, packages/app/features/browser/browserPaymentPresentation.ts, packages/app/hooks/useA2UINavigation.ts -->
<!-- covers: route:BrowserWallet -->

Phone: when your bot has a purchase ready, its card in your DM has a `View details` button and a `Review payment` button (or `Connect Link`, to connect your Link account first). `Review payment` opens the payment details, with the merchant, amount, items and a preview of the live checkout. Compare them with the checkout. If the payment method is one saved on this site, tap `Authorize payment`; otherwise pick a payment method and tap `Prepare Link approval`. `Cancel request` ends it while it is open.
Who: only from a DM with your own bot.
Notes: connecting does not approve any purchase. Once approved, the screen says `Payment approved`, and your bot then fills the checkout. Nothing is submitted until you approve.

## Ask Tlon for more credits when my bot pauses scheduled tasks
<!-- src: packages/openclaw/src/credit-increase-request.ts, packages/openclaw/src/cron-budget-hold.ts, packages/app/ui/components/ChatMessage/StaticChatMessage.tsx, packages/app/utils/creditIncreaseRequest.ts -->

Phone: when your token credits run low, the bot pauses your scheduled tasks and sends a message saying so, with a `Request credit increase` button. Tap it. The button changes to `Credit Increase Requested`.
Who: hosted accounts with a Tlonbot.
Notes: the request goes to Tlon and nothing is posted in the chat. If it can't be sent you'll see `Couldn't send the request. Please try again.`

## See what my bot did to produce a reply
<!-- src: packages/app/ui/components/ChatMessage/ChatMessageActions/MessageActions.tsx, packages/app/ui/components/Channel/ContextLens/ContextLensButton.tsx, packages/app/ui/components/Channel/ContextLens/ContextLensRunSheet.tsx, packages/app/ui/components/Channel/ContextLens/RunSummary.tsx, packages/app/ui/components/Channel/ContextLens/RunInspector.tsx, packages/app/ui/components/Channel/ContextLens/CopyRawPayloadButton.tsx, packages/app/ui/components/Channel/ContextLens/lensPost.ts, packages/app/ui/components/Channel/ContextLens/format.ts, packages/app/features/lens/ContextLensRunScreen.tsx, packages/app/ui/components/Channel/Scroller.tsx -->
<!-- covers: route:ContextLensRun -->

Phone: press and hold a reply from your bot and tap `View bot run`, or tap the small circled "i" under the reply. A `Bot run` sheet shows the outcome plus `Context`, `Run`, `Tools`, `Writes`, `Model` and `Runtime`. Tap `Expand` for the full view, which adds `Trigger`, `Output` and `Persistence` sections and a `Copy raw` button.
Desktop: hover the reply and open its three-dot menu for `View bot run`. It opens in a panel to the right of the chat.
Who: the bot's owner, on replies that carry run details.
Notes: a run that is no longer stored shows `Bot run unavailable`.

## See my bot's recent runs in a chat
<!-- src: packages/app/ui/components/Channel/ChannelHeader.tsx, packages/app/ui/components/Channel/index.tsx, packages/app/features/lens/ContextLensRunsScreen.tsx, packages/app/ui/components/Channel/ContextLens/useContextLensStore.ts, packages/app/ui/components/Channel/ContextLens/ContextLensPanel.tsx -->
<!-- covers: route:ContextLensRuns -->

Phone: open a chat your bot is in and tap the icon of two short horizontal lines at the top right. `Bot runs in this channel` lists each run with its status, time and a short preview. Tap one to open it.
Desktop: the same icon opens and closes a `Context Lens` panel beside the chat.
Who: the bot's owner. The icon shows in the bot's DM, or in a channel of a group the bot belongs to, once the app holds run records for that bot.
Notes: an empty list reads `No bot runs yet`. Notebooks don't have this icon.

## Ask my bot to try again after a reply failed
<!-- src: packages/app/ui/components/Channel/ContextLens/RunSummary.tsx, packages/app/ui/components/Channel/ContextLens/format.ts, packages/app/ui/components/Channel/ContextLens/ContextLensRunSheet.tsx, packages/app/ui/components/ChatMessage/ChatMessageActions/MessageActions.tsx -->

Phone: open the run: press and hold the bot's message and tap `View bot run`, or pick it from the list of runs in that chat. Tap `Retry` beside the status.
Desktop: `Retry` is in the panel that opens beside the chat.
Who: the bot's owner.
Notes: `Retry` only appears on runs that ended as `No reply`, `Timed out`, aborted or with an error. After a tap it reads `Retrying…` for a few seconds.

## Rate a reply from my bot
<!-- src: packages/app/ui/components/ChatMessage/BotFeedbackRow.tsx, packages/app/ui/components/ChatMessage/BotFeedbackSheet.tsx, packages/app/ui/components/ChatMessage/ChatMessage.tsx -->

Phone: under each reply from your bot are a thumbs-up and a thumbs-down. Tap one. A `Share feedback` sheet opens where you can switch between `Helpful` and `Not helpful`, tick reasons, add a note and tap `Send feedback`. Tap the same thumb again to clear your rating.
Desktop: the thumbs may only appear while you hover the reply.
Who: only on replies from your own hosted Tlonbot.
Notes: the sheet says `Your feedback and this thread are shared with Tlon.`

## Approve or block someone who wants to use my bot
<!-- src: packages/openclaw/src/monitor/approval.ts, packages/openclaw/src/monitor/index.ts, packages/app/ui/components/ChatMessage/StaticChatMessage.tsx, packages/app/ui/components/PostContent/A2UIBlock.tsx -->

Phone: the bot sends you a card in your DM with it, headed `DM access`, `Channel access` or `Group invite`. It names the person and may quote their message; `View message` jumps to it when it's there. Tap `Allow`, `Reject` or `Block`.
Who: the bot's owner.
Notes: tapping a button sends the matching command for you, such as `/allow <request-id>`, as a message in the chat. The button you tapped then greys out. You can still type the commands yourself; `/pending` lists open requests.

## Answer a card or buttons my bot sends in chat
<!-- src: packages/app/ui/components/PostContent/A2UIBlock.tsx, packages/app/ui/components/ChatMessage/StaticChatMessage.tsx, packages/app/ui/components/PostContent/McpConnectControl.tsx, packages/app/hooks/useA2UINavigation.ts -->

Phone: some bot messages show as a card with buttons, choices or a list of services. Tap a button or a choice to answer. Your answer is posted in the chat as a message from you, and the control then greys out so it can't be sent twice.
Desktop: the same, except that a service that isn't connected opens Tlon's bot settings web page.
Who: cards show in one-to-one DMs. In a group channel only the group's host sees them, and only on messages from that workspace's bot. Everyone else sees a plain-text version.
Notes: on a card that lists services, connected ones can be ticked for that workspace. Tapping one that isn't connected opens the screen to connect it.

## How do I tell that an account is a bot?
<!-- src: packages/app/ui/components/BotBadge.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/ui/components/AuthorRow.tsx, packages/shared/src/domain/botIdentity.ts, packages/shared/src/domain/botLiveness.ts -->

Phone: bots carry a small `Bot` badge beside their name: on their messages, on their profile, and in member lists, contact lists and the @-mention picker. `Bot · Offline` means the bot has reported that it is not running.
Notes: the badge shows for Tlon-hosted bots and for any account that declares itself a bot. It is the account's own claim, not something Tlon checks.

## What's on my bot's profile?
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx, packages/app/ui/components/BotBadge.tsx, packages/app/ui/components/Channel/ChannelHeader.tsx, packages/app/utils/botSettings.ts, packages/app/ui/components/BotSystemPrompts.tsx -->

Phone: in the Bot tab, tap the bot's name at the top. The profile shows its avatar, its name with a `Bot` badge, and its username (tap to copy). Below are `Message` and `Add` (it reads `Added` once the bot is a contact), with `Block` in the three-dot menu (not on your own bot), then a `Bot settings` card, its `Status` and `About` text if it has any, and `Node` and `Sponsor` tiles showing whether it can be reached.
Desktop: open your DM with the bot and click its name at the top. `Bot settings` on the profile opens Tlon's bot settings web page.
Who: the `Bot settings` card only shows on your own bot's profile. On your own bot, `Scheduled tasks` sits in that card with a count. On the phone, prompt files are under `Advanced` in the bot settings instead; on desktop, a `Prompt files` row appears below the card when the app can read the bot's files.

## Change my bot's instructions, personality or tools
<!-- src: packages/app/features/settings/BotPromptFilesScreen.tsx, packages/app/features/settings/BotPromptFileScreen.tsx, packages/app/ui/components/botPromptFiles.ts, packages/app/features/settings/useOpenBotPromptFiles.ts, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/settings/bot/BotSettingsSections.tsx, packages/app/ui/components/BotSystemPrompts.tsx -->
<!-- covers: route:BotPromptFiles, route:BotPromptFile -->

Phone: on the Settings tab, tap your bot's `Advanced` row, or in the Bot tab tap the bot's name, then `Prompt files`. Tap a file. Only `Personality` and `Identity` take additions: tap `Add instructions` or `Edit additions` (the first time, confirm `Continue`), type, then tap `Save changes`. The others are `Read-only`.
Desktop: click the gear, then `Prompt files`.
Who: the bot's owner.
Notes: your additions sit under Tlon's default text and show `Customized`. `Reset to default` removes all additions.

## Tell my Tlonbot how to behave in one workspace
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/ui/components/WorkspaceInstructionsSheet.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open the workspace's `Workspace info & settings` and tap `Sato instructions`. Type in the `Instructions` box, tap `Preview` to see it rendered, then tap `Save changes`.
Desktop: the same row is on the workspace's `Workspace info & settings` screen, which you open from its three-dot menu.
Who: only the workspace's host. The row is missing when your node is too old for it.
Notes: the bot reads these on every reply in the workspace's channels, and the row shows `On` once there are instructions. The sheet says "Anyone in this group can read these." These are not the bot's own instructions, which are in its prompt files.

## How do I know my bot is working on a reply?
<!-- src: packages/app/ui/components/Channel/useConversationComputingState.ts, packages/app/ui/components/Channel/ThinkingState.tsx, packages/app/ui/components/Channel/useShouldShowThinkingState.ts -->

Phone: while a bot is working, a line with a spinner appears at the bottom of the chat. It reads `Thinking...` unless the bot reports what it is doing. With two bots working it names both; with more it gives a count.
Notes: this shows in one-to-one DMs and in chat channels of groups only, not in group DMs. In a group chat the bot's avatar sits beside the line.

## Pick a slash command from a menu while typing
<!-- src: packages/shared/src/store/useBotSlashCommandManifest.ts, packages/shared/src/domain/slashCommands.ts, packages/app/ui/components/SlashCommandPopup.tsx, packages/app/ui/components/BareChatInput/useSlashCommands.ts -->

Phone: in a chat with a bot, type a slash as the first character of a message. A menu of commands appears and narrows as you keep typing. Tap one to put it in the message box, add anything it needs, and send.
Desktop: the arrow keys and Enter pick a command; Escape closes the menu.
Who: the menu shows in a DM with a bot, and in a group chat channel that has exactly one bot of yours as a member.
Notes: the phone shows up to 4 matches at a time and desktop up to 7. The menu includes commands such as `/model`, `/new`, `/pending` and `/allow`.

## What do I see if I self-host instead of using a hosted Tlonbot?
<!-- src: packages/app/hooks/useBotDmTab.ts, packages/app/features/settings/SettingsScreen.tsx, packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/BotSettingsScreen.tsx, packages/app/ui/components/ChatMessage/ChatMessage.tsx, packages/shared/src/store/useBotSlashCommandManifest.ts, packages/app/ui/components/BotBadge.tsx -->

Phone: there is no Bot tab, and the Settings tab has no bot rows; it starts at `Your profile`. The app opens on the Workspaces tab.
Notes: the bot settings screens work through Tlon's hosting, so the model, API key, subscription, connected service and permission screens are not available. Opened without a Tlon hosting login they show `Cannot access bot settings.` A bot you run yourself can still get the `Bot` badge, the slash-command menu in its DM, and run details on its replies. Thumbs-up and thumbs-down ratings are for hosted Tlonbots only.

## Why does bot settings say "Logout Required"?
<!-- src: packages/app/features/settings/BotSettingsScreen.tsx, packages/app/features/settings/BotMcpSettingsScreen.tsx, packages/app/features/settings/bot/useHostingSession.ts, packages/app/features/settings/SettingsScreen.tsx, packages/app/ui/components/SettingsScreenView.tsx -->

Phone: your Tlon account login on this phone has expired. The `Logout Required` alert offers `Logout` and `Cancel`. Tap `Logout`, log back in, and bot settings will load again.
Desktop: not in the desktop app.
Who: hosted accounts with a Tlonbot.
Notes: when this happens the Settings tab shows a single `Bot Settings` row where the bot sections usually are, with a `Prompt files` row under it. Tapping `Bot Settings` brings up the alert.
