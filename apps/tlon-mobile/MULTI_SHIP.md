# Multi-ship sign-in on Android and iOS

One installation can keep **one Tlon Hosting login and multiple self-hosted ships**. The selected ship owns the UI, message sync, live subscriptions and composer. Switching opens its Workspaces screen. This does not select among several ships on one Hosting account.

## Try it

1. Build a new native binary. Sign in to a hosted ship with a password or connect a self-hosted ship with its reachable URL and `+code`. Prefer HTTPS.
2. Tap the Workspaces title, the sending sigil in a chat, or **Settings → Switch or add a ship**. Add another ship. Back cancels an unfinished addition. A second Hosting slot and duplicate ship identities are blocked.
3. Leave a draft on one ship and set different themes on two ships. Switch from both Workspaces and Settings. Verify the sender, tray palette, workspace list, draft and unread counts. Restart during a switch and during an unfinished addition.
4. Try an unreachable ship or an expired session. Use **Switch ships** to get back to another account. If a saved login cannot reconnect and Settings is unavailable, the picker offers a confirmed logout for that ship. Restart and check that the other sessions still work.

Finish sends and uploads before switching. A change of runtime can interrupt work in flight. Revoked sessions can still require sign-in.

## Isolation and migration

- The original login keeps the `legacy` profile, `tlon.sqlite` and existing storage keys. The shared storage adapter migrates the old `store` record only after native storage accepts it. Additional logins start in unique provisional profiles. Each has a separate database, key prefix, SecureStore Hosting credentials, drafts, navigation state and sync cursors. Database files retain the app's existing SQLite protection.
- Android uses encrypted preferences in `storage/ShipProfiles.kt`. iOS writes the directory, selected ID and ship sessions as one app-only Keychain item in `ios/ShipProfiles/ShipKeychain.swift`. It is device-local and available after first unlock. An installation marker prevents a reinstall from recovering old sessions.
- `packages/app/lib/changeShip.native.ts` drains pending credential writes. Native code commits the selection before the outgoing client stops or clears any local data. A rejected selection leaves that session usable. The replacement React host captures one profile before opening a database, including on background launch. Each activation has a new identity, so a late callback from the first visit to A cannot write after A → B → A. Sign-out queues deletion of the retired database and its journals after teardown.
- Android's cookie jar and the iOS fetch wrapper bind ship cookies to scheme, host **and port**. The login endpoint never gets an old ship cookie. iOS disables automatic cookie storage in Expo and React Native, blocks redirects carrying credentials and isolates the Hosting account WebView. The original single-login notification service can use a copy of that ship's cookie. The directory is never shared with extensions.
- The tray follows the active ship's theme. Pending links from an earlier launch are skipped on switch. Incoming shares require choosing a destination and show the sending identity when several ships are saved. Legacy channel shortcuts lack a ship ID and are disabled on iOS after a change of identity.

Native reloads exercise three existing dependency patches. Expo Modules Core reuses Android view handles, Reanimated releases its operations loop when the old UI manager goes away, and op-sqlite on iOS waits for the previous runtime to release its process-wide database list. Recheck teardown, memory and animations when upgrading. See [patch notes](../../patches/README.md).

## Notification delivery

**Primary for push** identifies the ship registered for the device's APNs or FCM address. Hosting gets priority because a hosted node can sleep. Otherwise the first saved self-hosted ship owns push. Switching does not move the binding. A successful registration request does not guarantee delivery.

A provider UID alone cannot establish which ship received an event. After a change of identity, show a generic alert and open the picker on tap. Avoid resolving the UID, dismissing a channel, or marking messages read against the selected database. Late notifications can arrive after logout, so this safeguard persists even if only one ship remains.

On iOS, starting an addition or removing a profile writes a one-way marker in the existing App Group before committing the change. Both notification service targets check the marker before fetching and again before delivery. They stop using the original login's shared changes cache and rich previews. Normal per-ship sync continues. The provider's original APNs alert must also be safe if iOS [bypasses or times out the extension](https://developer.apple.com/documentation/usernotifications/modifying-content-in-newly-delivered-notifications).

Self-hosted ships without registered push get best-effort activity checks on activation, every two minutes in the foreground and during scheduled background sync. These requests use the existing activity registry paths, a separate credential per origin, bounded responses, deadlines and no redirects. The current foreground ship is skipped. A newer summary with a rising notification count can show **New** in the picker and a local alert. Only the `all` setting permits summary alerts because a count cannot prove that a specific event passed a narrower filter.

iOS checks at most two ships at once with a shared 15-second deadline. If that expires, the next check in the same process starts at the first untried ship. Before first unlock the background task skips sync. Unlock the device and tap **Try again** if the app could not open the Keychain.

Offline ships, expired sessions, unchanged counts and operating-system scheduling can delay or miss alerts. Hosting has no polling fallback. If the picker reports that push is unregistered, open the primary ship and check notification permissions. Reliable instant alerts on every ship need provider support for multiple device bindings, explicit recipients and individual revocation.

## Build and verification

Use the repository's pinned pnpm, run `pnpm install --frozen-lockfile` and `pnpm build:packages`, then follow the [mobile setup](./README.md). A JS-only update cannot add the native bridge. Keep the bundle and native binary paired when distributing a preview. A downgrade to a single-login binary cannot read the new directory. Plan for reauthentication and preserve local drafts before rollback.

### iOS

From `apps/tlon-mobile`, run `pnpm test-ship-profiles` with Swift 5.8 or newer on macOS or Linux. On a Mac, pass an installed simulator destination to run the same tests under iOS. The script builds a temporary Swift package, so it works independently of CocoaPods and the missing bridging header in the legacy `LandscapeTests` target.

```sh
pnpm test-ship-profiles "platform=iOS Simulator,name=iPhone 17"
pnpm test-native-cache
```

For the app, install Pods and build `ios/Landscape.xcworkspace` with scheme `Landscape-preview` or `Landscape`. Sign the app, notification service and share extension for the same Apple team with matching App Groups (`group.io.tlon.groups.preview` or `group.io.tlon.groups`). Use the matching APNs environment and notification service. No additional shared Keychain entitlement is needed.

Before release, test a signed upgrade and a clean install on a physical iPhone. Check Keychain access after reboot and first unlock, same-host ships on distinct ports, repeated switches under sync load, cancellation, password and code-based sign-in, reauthentication, per-ship logout and reinstall. Verify links and shares, memory and animations, and APNs while foregrounded, locked, terminated and mid-switch. Include cold taps, an expired extension, an unavailable ship, background scheduling, a change of push owner and delayed events after logout. Confirm there are no wrong-ship previews, sends, reads or dismissals. These device checks are outstanding.

### Android

For a sideloadable preview, run the following from `apps/tlon-mobile/android` with JDK 21, platform 37 and NDK 27.2.12479018.

```sh
APP_VARIANT=preview IGNORE_COSMOS=true NODE_ENV=production \
  ./gradlew :app:assemblePreviewRelease \
    -PstandaloneShipPreview=true \
    -PreactNativeArchitectures=arm64-v8a,x86_64
apksigner sign --ks "$PREVIEW_KEYSTORE" --out multiship.apk \
  app/build/outputs/apk/preview/release/app-preview-release.apk
apksigner verify --print-certs multiship.apk
```

Use the same private preview key for updates. The standalone build embeds its JS bundle, disables Expo updates and skips automatic Crashlytics reporting and uploads. Keep test endpoints and credentials out of the environment and local Expo files.

## Test evidence and limits

- Xcode 26.4.1 built the unsigned preview app for ARM64 iPhone and the standard app for the Intel iPhone simulator, including their extensions. The ten profile tests passed on iOS, macOS and Linux. The native cache tests passed on macOS.
- A temporary XCTest bundle hosted by the standard app exercised the native bridge with one simulated hosted and two self-hosted logins. It verified Keychain writes and accessibility, same-host cookie isolation by port, the App Group alert marker, rejection of stale writes after switching back and removal of a single profile. This check used new bridge instances and synthetic credentials. The full React Native transition with live ships still needs an iPhone test.
- The previous Android release preview supported password sign-in to Hosting and self-hosted `+code` sign-in on a phone. An emailed code failed on the sideload, which lacked reCAPTCHA configuration. Verify issuance separately on a configured build.
- On an x86-64 Android emulator, 36 consecutive switches between disposable ships produced 1,469 observed requests with no wrong-ship cookies or extra logins. The switching cover lasted 292 ms at the median and 329 ms at the 95th percentile, excluding network catch-up. A separate mixed-account run used a Hosting fixture backed by a fourth ship. All 12 switches selected the expected sender and preserved a single push owner.
- The themed Android update retained two logins in place. A settings fixture supplied the missing theme endpoint on the test ships. Local notification checks exercised a muted and an unmuted ship, duplicate suppression and opening the picker from a tap.
- Repeat with real provider delivery on both platforms, including token rotation, interrupted sends, large histories and long background sessions. Android timings do not predict iPhone performance.
