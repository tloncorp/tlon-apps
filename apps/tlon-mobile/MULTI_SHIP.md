# Multi-ship Android preview

This build keeps one Tlon Hosting identity and multiple self-hosted ships signed in. One ship at a time owns the visible app, live subscriptions and sync. It does not combine inboxes, keep a live connection to every ship, or select among ships on a single Hosting account. The normal iOS app still uses one login.

The signed test APK is `Tlon-MultiShip-61292ef420.apk`, version `9.5.11-multiship.2` (109), built from the code at `61292ef420`. Its SHA-256 is `46601bdff90ea2f77fc10dbf325d7c848d2b32d9814b01b64158da686aa9b9f9`. Install it over the first private preview to keep your logins. A local rebuild signed with another key will have a different digest.

## Trying it

1. Install the signed APK on Android 9 or later, on arm64 or x86-64. Look for **Sato - Preview** (`io.tlon.groups.preview`). The stable app can stay installed. Android will reject an update to an existing preview signed with a different key. Removing that preview erases its local sessions, caches and drafts.
2. Choose **Sign in with Tlon Hosting** or **Connect a self-hosted ship**. For self-hosted, use the ship's reachable URL and access code. Prefer HTTPS. For Hosting, use an existing email and password, or **I already have a login code** with the same email or international phone number used to request it. This sideload has no Android reCAPTCHA configuration for issuing codes or creating accounts.
3. Tap the title at the top of Workspaces, or use **Settings → Switch or add a ship**. Add the next ship and finish its onboarding. Back cancels an unfinished addition. The Hosting option disappears once its slot is occupied. A duplicate ship is rejected even if reached through a different URL.
4. Select a saved ship. Check the ship name above Workspaces and the sending sigil in the chat composer. Tap the sigil to switch from a conversation. Switching starts on the selected ship's Workspaces screen. A saved draft should be there when you reopen its conversation. Finish uploads and sends before switching, since changing runtimes can interrupt in-flight work.
5. Use **Switch ships** to leave a blocked connection or expired Hosting prompt. Reconnection must identify the saved account. Logging out removes the selected login and its local data, then selects a remaining ship if there is one. Expired or revoked credentials can still require a new sign-in.

For a quick isolation check, add two self-hosted ships and a hosted ship, leave an unsent draft in one workspace, and switch through all three. Reopen the app with a different ship selected. Check the visible sender, draft, unread state and workspace list on each ship. Then log out of just one and check the others again.

## How switching works

- Android's `storage/ShipProfiles.kt` keeps a directory, selection, push ownership and ship credentials in the app's encrypted preferences. A new login gets a provisional UUID. It enters the directory when the ship login is saved. A login cannot change an existing slot's identity or type. The old single login migrates into the original slot, retaining `tlon.sqlite` and existing key names.
- `packages/shared/src/db/activeProfile.native.ts` captures the profile when a React runtime starts, including background entry. Each additional profile has its own SQLite file and key prefix, including SecureStore Hosting state, drafts and sync cursors. Installation bookkeeping remains global. The databases still have the app's ordinary SQLite protection. Encryption of credentials does not encrypt chat history.
- `packages/app/lib/changeShip.native.ts` validates the requested transition and stops the client. Native selection commits before React reloads. An Activity-owned cover shows the destination while the old host releases its modules. The new JS runtime creates fresh query, subscription and work queues for the selected database. No logout or database wipe runs on a switch. Removed profiles are retired and their database is cleaned after the old handles close.
- `storage/ShipCookieJar.kt` binds requests to one activation and exact scheme, host and port. An old activation cannot publish credentials after a switch, even when switching back to the same ship. The Hosting session stays separate. Self-hosted reauthentication cannot borrow a Hosting access code.
- The Android bridge is used only when available. A previous binary cannot gain this capability from an OTA JavaScript update. The standalone preview embeds its bundle and disables Expo updates and automatic Crashlytics collection and mapping uploads.

### Native lifetime fixes

The first Android build retained old Fabric registries. Android heap profiling attributed the growing allocations to Expo view descriptors and React Native's raw props parsers. Two small changes to the existing dependency patches address separate causes.

- Expo Modules Core registers each Android view using a pointer to its name as the Fabric handle. Names with the same text must resolve to the same pointer across runtimes. The patch interns the immutable names under the existing state-prop lock and releases that lock before registering with React Native.
- Reanimated's updates manager owns the CSS registries, which own the operations loop. The loop now holds a weak link back to the manager. Each frame temporarily retains the manager while it works, and a late frame stops when the owner has gone away. This change touches shared C++, so iOS needs a build and animation regression pass even before enabling its picker.

Recheck both patches when upgrading dependencies. In one process, repeat switches with the picker opening and closing, monitor native heap and count React Native UI manager destructions alongside `ShipSwitch` entries. A lower peak alone can hide a smaller leak per switch.

## Notifications

Grant notification permission, then look for **Primary for push** in the picker. The normal provider registration uses the device FCM token for one ship. Hosting gets priority so an inactive hosted node does not have to be polled. Without Hosting the first saved self-hosted ship owns push. Switching does not move that binding. Registration status reflects the registration request, not a delivery receipt.

Once the device has used several identities, provider events without a reliable recipient produce a generic **New activity** alert. Tapping opens the picker. There is no message preview, conversation routing, cross-ship dismissal or mark-as-read from that alert. A late push may come from a previous binding, so this conservative mode persists after removing a ship.

For other self-hosted ships, Android checks the desk's notified activity summary and notification setting with a dedicated per-origin request. It also checks a self-hosted primary if push has not registered. Checks run on activation, every two minutes while in use and with the existing scheduled background sync. They are throttled for 45 seconds, with at most three requests in parallel, a five-second deadline per request, no redirects, and a 512 KiB summary limit.

A newer aggregate with a rising notification count and permission `all` can show **New activity on ~ship** and **New** in the picker. The active foreground ship is skipped. `some` and `none` suppress summary alerts because the aggregate cannot prove a particular event is permitted. Offline, sleeping or incompatible ships, unchanged counts, expired logins and Android background limits can delay or miss alerts. Hosting has no polling fallback when push is unavailable. Reliable instant alerts across accounts would require provider support for multiple bindings per device, a trusted destination on each event and per-binding unregistration.

## What iOS still needs

1. Implement the `ShipProfiles` bridge for the app and headless startup before resolving the database. Store credentials in a shared Keychain access group, with only routing metadata in the App Group. Migrate `ios/Shared/Storage/LoginStore.swift` and namespace the shared contact, group, club, channel, settings and changes stores and `ios/BackgroundCache.swift`. Enable the iOS branch of both module lookups in `activeProfile.native.ts` and `packages/app/lib/shipProfiles.ts` only when this is in place.
2. Replace shared cookie forwarding in `ios/Landscape/AppDelegate.swift` and `ios/Shared/Extensions/Alamofire+sessionWithSharedCookieStorage.swift`. Scope URLSession, RN, Expo, Alamofire and web content to the selected origin. Update `ios/Landscape/UrbitModule.swift` to validate and publish cookie refreshes to the matching activation.
3. Implement a safe React host teardown and recreation on iOS or explicitly isolate every singleton. Cover the old view during handoff, close database handles, stop streams and background tasks, invalidate stale completions, and reopen the selected profile after interruption. Keep deep links, pending taps, share actions and Siri intents from acting under the wrong sender.
4. Coordinate the app, `ios/Notifications/NotificationService.swift` and `ios/Shared/Notifications/PushNotificationManager.swift`. Use a single APNs owner until provider support exists. Never resolve an ambiguous UID against the foreground login. A safe generic payload must also work when the extension times out. Respect iOS background limits for additional checks.
5. Build the app and extension with matching entitlements on macOS. Test on physical iPhones with APNs, including cold launch, locked-device delivery, app termination, account removal, reauthentication, two ports on the same host, background expiry, drafts and rapid switching. No iOS build or device test was performed for this preview.

## Reproducing the Android build

Use the repo's pinned pnpm and compatible Node version. This test used Node 24, pnpm 11.9, JDK 21, Android platform 37 and NDK 27.2.12479018. Set `ANDROID_HOME` or `android/local.properties`. Use the existing preview Firebase configuration. Keep test URLs, credentials and automation variables out of the build environment and any local Expo env files.

```sh
pnpm install --frozen-lockfile
pnpm build:packages
cd apps/tlon-mobile/android
APP_VARIANT=preview IGNORE_COSMOS=true NODE_ENV=production \
  ./gradlew :app:assemblePreviewRelease \
    -PstandaloneShipPreview=true \
    -PreactNativeArchitectures=arm64-v8a,x86_64
```

The Gradle output uses the project's development signing configuration. For a direct install, sign the generated APK with a private preview key. Keep that key for updates. Never include passwords in the repository.

```sh
apksigner sign --ks "$PREVIEW_KEYSTORE" --out multiship.apk \
  app/build/outputs/apk/preview/release/app-preview-release.apk
apksigner verify --print-certs multiship.apk
aapt dump badging multiship.apk
sha256sum multiship.apk
```

## Test record

The test environment used an x86-64 Android emulator and disposable local Urbit 4.6 ships with the Groups desk. A test proxy checked ship cookie names on a shared hostname with different ports. No production credentials were used. An initial build ran the project's default Crashlytics mapping upload task. Remote receipt is unknown. The standalone build disables that task.

| Scope | Evidence |
| --- | --- |
| Self-hosted | Signed in to three independent ships. Verified duplicates, cancellation after a cold restart midway through adding a ship, switching away from an unreachable ship, app restart, APK replacement, isolated workspace lists and a saved chat draft. |
| Signed download | A full HTTPS download matched the signed file byte for byte. A range request returned the matching tail of the file. The downloaded APK passed signature verification, ZIP alignment and native library checks for 16 KiB page sizes on both ABIs. It installed over the prior private preview and retained all three self-hosted logins. On a separate clean install, each ship logged in once. All three survived a switch and a cold restart with the selected ship intact. |
| Switching | In 36 consecutive switches on the signed release, the expected ship and workspace list appeared every time. The proxy observed 1,469 requests, zero additional logins and no cookie for another ship. The native switching cover lasted 246–398 ms, with a 292 ms median and 329 ms 95th percentile. These emulator measurements exclude network catch-up. |
| Memory | All 36 switches in one process released their old Scheduler, UIManager and UIManagerBinding. Native heap PSS at switches 12, 24 and 36 was 50, 54 and 56 MiB. Total PSS at switch 24 was 225 MiB, down from over 1.8 GiB in the first preview. Longer sessions and other devices still need testing. |
| Mixed accounts | A local Hosting API fixture was backed by a fourth Urbit ship. Tested Hosting first and last. Verified password and issued-code sign-in, suppression of a second Hosting login, reconnect on expiry, rejection of a different identity, switching out of recovery, and logout of only the hosted identity. All three self-hosted sessions survived removal of the original hosted login and a restart. |
| Mixed accounts after the native fixes | Added the hosted identity to three self-hosted logins. All 12 switches showed the right sender and workspace list, kept Hosting as the only push owner and left the second Hosting login unavailable. The proxies saw 500 requests with zero additional logins, wrong-ship cookies or HTTP 401s. A cold restart restored the hosted identity and all four entries. |
| Notifications | Created local activity entries on two real test desks. On the downloaded release, only the unmuted ship produced an Android tray alert. Its tap opened the picker with that ship marked new. Also exercised a simulated summary, duplicate suppression and an unavailable ship. |
| TypeScript and tests | Mobile, app, shared and API type checks passed. Focused Vitest runs passed 228 app, 128 API and 7 shared tests. All 13 Android JVM tests passed. |
| Mobile Jest | 226 tests passed across 19 suites. The remaining `src/__uitests__/App.test.tsx` failed before running its tests because Jest could not load `ExpoSpeechRecognition`. The same failure reproduced against the unmodified base at `a7fe985ce4`. |

Comparing all 1,364 files in the final mixed-account APK and the download showed differences only in the two endpoint settings (`apiUrl` and `shipUrlPattern` in `assets/app.config`) and signing metadata. Rebuilding with the endpoint overrides removed reproduced the downloaded APK byte for byte.

### Repeating the isolation and alert checks

Use disposable ships and an emulator. For a stronger origin check, route multiple real ship endpoints through the same hostname on distinct ports. Observe only the request method, path, status and cookie name. Never log access codes, cookie values, message bodies or session headers.

- Start a new workspace on one ship. Switch between that ship and two others, including via the chat sigil. Check the sender and workspace list after each switch. Count new requests to `/~/login` and watch for any `urbauth-~ship` name that does not belong to the target origin. The Android `ShipSwitch` log tag records the duration of the native cover.
- While a third ship is active, cause a new notified event on each of the others. Allow all notifications on one and disable them on the other. Check the Android tray after a foreground check and again after an idle interval. The second ship must stay quiet. A tap on the first alert should show the picker. Reopening the app with the same counts should produce no second alert.
- Interrupt adding another account by restarting the app. Cancel the pending sign-in. Check the previous workspace, then remove only that ship. Restart again and confirm the removed entry stays gone and other credentials still work.

### Still unverified

Test an actual Tlon Hosting login, passwordless code issuance in a configured build, phone verification, suspended or migrating hosted nodes, real credential rotation and an upgrade from an earlier official single-ship login. The delivered preview uses the normal production endpoint defaults. The local Hosting fixture establishes client behavior only.

Physical arm64 phones, Google Play Services token delivery, provider handoff and revocation, push while killed, Android's discretionary background scheduling, battery cost, large histories and many saved profiles still need field testing. Check media uploads, interrupted sends, notification races, external links, sharing, accessibility and device-specific process death before upstream release. No desktop or browser UI tests were run.
