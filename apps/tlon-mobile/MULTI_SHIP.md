# Multi-ship Android preview

This build keeps one Tlon Hosting identity and multiple self-hosted ships signed in. One ship at a time owns the visible app, live subscriptions and sync. It does not combine inboxes, keep a live connection to every ship, or select among ships on a single Hosting account. The normal iOS app still uses one login.

The signed test APK is `Tlon-MultiShip-fa9957734f.apk`, version `9.5.11-multiship.3` (110), built from the code at `fa9957734f`. Its SHA-256 is `3b55ff59b2a29530147d6a0afcbc1362a79abe542abfc45485df8a6a7f9c85f9`. Install it over the previous private preview to keep your logins. A local rebuild signed with another key will have a different digest.

## Trying it

1. Install the signed APK on Android 9 or later, on arm64 or x86-64. Look for **Sato - Preview** (`io.tlon.groups.preview`). The stable app can stay installed. Android will reject an update to an existing preview signed with a different key. Removing that preview erases its local sessions, caches and drafts.
2. Choose **Sign in with Tlon Hosting** or **Connect a self-hosted ship**. For self-hosted, use the ship's reachable URL and access code. Prefer HTTPS. For Hosting, use an existing email and password. An emailed code failed in field testing. This sideload has no Android reCAPTCHA configuration for issuing codes or creating accounts.
3. Tap the title at the top of Workspaces, or use **Settings → Switch or add a ship**. Add the next ship and finish its onboarding. Back cancels an unfinished addition. The Hosting option disappears once its slot is occupied. A duplicate ship is rejected even if reached through a different URL.
4. Select a saved ship. Check the ship name above Workspaces and the sending sigil in the chat composer. Tap the sigil to switch from a conversation. Switching starts on the selected ship's Workspaces screen. A saved draft should be there when you reopen its conversation. Finish uploads and sends before switching, since changing runtimes can interrupt in-flight work.
5. Use **Switch ships** to leave a blocked connection or expired Hosting prompt. Reconnection must identify the saved account. Logging out removes the selected login and its local data, then selects a remaining ship if there is one. Expired or revoked credentials can still require a new sign-in.

For a quick isolation check, add two self-hosted ships and a hosted ship, leave an unsent draft in one workspace, and switch through all three. Reopen the app with a different ship selected. Check the visible sender, draft, unread state and workspace list on each ship. Then log out of just one and check the others again.

To check the tray, choose **Settings → Appearance → Gruvbox** on one ship and **Dracula** on another. Both are dark themes with different palettes. Open **Your ships** from Settings and Workspaces. The entire tray should use the current ship's colors, including the other ships' sigils. Switch and reopen the tray. The actions and checkmark should change from yellow-green to bright green.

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

## What iPhone support requires

The React tray already reads the active Tamagui theme. The two native module lookups in `packages/shared/src/db/activeProfile.native.ts` and `packages/app/lib/shipProfiles.ts` are Android-only. Keep iOS disabled until the following work is in place. No iOS build or device test was performed for this preview.

1. **Resolve the profile before opening storage.** Implement the `ShipProfiles` contract in Swift for foreground and background startup. Migrate the single login in `ios/Shared/Storage/LoginStore.swift` into the original profile without losing the existing database, credentials or drafts. Keep credentials in Keychain and give only the targets that need them access to [shared Keychain items](https://developer.apple.com/documentation/security/sharing-access-to-keychain-items-among-a-collection-of-apps). Use the existing App Group for routing metadata and profile-specific caches. Commit selection atomically and reject writes from a retired session, even after switching back to the same ship.
2. **Isolate network sessions.** `ios/Landscape/AppDelegate.swift` forwards the system cookie jar to the App Group. `ios/Shared/Networking/PocketAPI.swift` uses that shared jar and one login. Bind each React Native, Expo, URLSession, Alamofire and web-content request to the originating profile and exact scheme, host and port. Keep Hosting credentials separate. Replace the no-op cookie refresh in `ios/Landscape/UrbitModule.swift` with an identity-checked write.
3. **Switch the React runtime safely.** The app delegate creates the Expo React Native factory and `ios/Landscape/SceneDelegate.swift` starts the scene. Prototype teardown and recreation there first. Cover the transition, stop streams and pending work, close SQLite and restore the selected profile before showing its first frame. Verify that old UI managers and subscriptions are released and that a process interruption resumes on one consistent profile.
4. **Scope background data and external entry points.** In `ios/Shared/Storage/ChangesLoader.swift`, separate the shared `changes_cache.json` file, sync timestamps and acknowledgements by profile. Carry that ID through `ios/BackgroundCache.swift`, contact, group, club, channel and settings stores. `ios/SQLiteDB.swift` opens `default/tlon.sqlite` for `ios/Intents/ChannelEntity.swift`. Resolve the correct database and include the profile in shortcut identity. Route pending shares, deep links and Siri actions to their intended ship or ask the user before composing.
5. **Route push before fetching content.** Start with one APNs registration owner, preferring Hosting. In `ios/Notifications/NotificationService.swift`, check the intended ship before calling `ChangesLoader.sync` or `PushNotificationManager.parseNotificationUserInfo`. The latter can fetch a UID on the wrong ship. For ambiguous events, show a generic alert that opens the picker. Skip cross-ship dismissals and badge changes in `ios/Landscape/NotificationDismissHandler.swift`. The provider's original alert must be safe if the [extension times out](https://developer.apple.com/documentation/usernotifications/modifying-content-in-newly-delivered-notifications). Check additional ships in the foreground and opportunistically in the background. [Background notifications can be delayed or dropped](https://developer.apple.com/documentation/usernotifications/pushing-background-updates-to-your-app). Replace the tray’s Android-specific delivery text. Timely alerts for every ship without polling require provider support for multiple bindings, a trusted recipient and independent revocation.

**Release checks.** Build and sign the app, notification service and share extension on macOS with matching App Group and provisioning settings. Use a physical iPhone and a TestFlight build to test an existing single-ship upgrade, a hosted login plus two self-hosted ships on different ports of one host, repeated switches, per-ship themes and drafts, reauthentication and removal. Exercise APNs while locked, terminated and switching, delayed pushes after logout, extension expiry and a cold launch from a tap. Verify no wrong-ship previews, sends, reads or dismissals. Profile memory and check animations after repeated reloads because the Reanimated patch is shared.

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

### Themed preview (110)

The signed APK downloaded over HTTPS matched the build byte for byte. Resuming from a byte offset returned the correct final 16 KiB. The signer, native libraries and Expo endpoint configuration matched preview 109. The package passed signature and 16 KiB ZIP alignment checks.

Installed the download directly over 109 on an x86-64 Android emulator with two saved self-hosted logins. The local Urbit test ships lacked the `%settings` agent, so a loopback fixture supplied only the settings read for each ship. The ships handled authentication and chat traffic. Both logins survived the update, switching and a cold restart. Verified Gruvbox and Dracula in both Workspaces and Settings. For each theme the tray content below the rounded corners matched pixel for pixel across the two entry points. Changing one ship’s settings response to Sato Light also updated the tray on the next switch.

Mobile TypeScript, formatting and lint checks for the change passed. All three new tray tests passed, including Sato Light. The full mobile Jest run passed 229 tests across 20 suites. The same `ExpoSpeechRecognition` issue as in 109 blocked the remaining suite. The full run left an open handle and was repeated with `--forceExit`. The focused tests exited normally.

### Previous preview (109)

On an Android phone, a tester confirmed password sign-in to Tlon Hosting and self-hosted sign-in with `+code`. An emailed login code failed. The theme update leaves authentication unchanged. The remaining results in this section are from development testing through build 109.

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

Retest the themed build on a physical phone with a real hosted and self-hosted pair. Investigate the emailed-code failure separately. Test code issuance in a configured build, phone verification, suspended or migrating hosted nodes, real credential rotation and an upgrade from an earlier official single-ship login. The delivered preview uses the normal production endpoint defaults. The local Hosting fixture establishes client behavior only.

Physical arm64 phones, Google Play Services token delivery, provider handoff and revocation, push while killed, Android's discretionary background scheduling, battery cost, large histories and many saved profiles still need field testing. Check media uploads, interrupted sends, notification races, external links, sharing, accessibility and device-specific process death before upstream release. No desktop or browser UI tests were run.
