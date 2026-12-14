# iOS navigation results

Repeat visits to the newest messages showed earlier text and no visible centered spinner. This pass **does not meet the release targets**. On the same iPhone 17 simulator, every repeat conversation open still exceeded 50 ms on JS. A native push can expose a white destination before its React content appears. Cold Settings and Status can still block input for more than half a second.

[Setup and baseline](baseline.md) · [Ranked findings and experiments](findings.md) · [Before video](clips/base.mp4) · [After video](clips/estimate.mp4) · [Cold opens and Park](clips/estimate-first.mp4) · [Before data](runs/base.csv) · [After data](runs/estimate.csv)

## What changed per flow

Times are milliseconds, baseline → revised. These are individual trials including the press and native transition. JS and main are the longest observed run-loop intervals, with timing uncertainty described in the baseline. Text time means the first identifiable incoming messages, even if only partially through the slide.

| Reopen | First change | First text | Settled | Main | JS |
| --- | ---: | ---: | ---: | ---: | ---: |
| DM | 16 → 11 | 421 → 265 | 636 → 630 | 61 → 53 | 163 → 126 |
| Harbor shortcut | 14 → 17 | 639 → 355 | 654 → 787 | 81 → 79 | 323 → 192 |
| Park from panel | 146 → 142 | 417 → 252 | 602 → 594 | 64 → 34 | 176 → 168 |
| Basic Group | 13 → 12 | 547 → 354 | 657 → 620 | 79 → 72 | 273 → 178 |
| Untitled workspace | 10 → 10 | 352 → 247 | 647 → 630 | 53 → 52 | 185 → 161 |

- **Channels, DMs and groups.** First repeat messages appeared at original frames 15, 342, 727, 266 and 125 respectively. The shortcut had earlier content but settled 133 ms later. On first opens after restarting, the DM, Harbor, Park and Basic Group showed static outlines before text. Untitled went from white to messages. First text in table order took 344, 460, 312, 429 and 267 ms. Basic Group hit 103 ms on main. These are first opens with a synced database. An identical second install with no prior visits was not measured.
- **Tabs.** Cold Activity settled in 341 ms both times. Cold Settings settled in 1035 → 893 ms while main peaked at 661 → 685 ms. On return, Settings main took 39 → 29 ms and Home settled in 299 → 298 ms. Retained tabs showed their previous content.
- **Thread, profile and sheet.** Thread JS took 131 → 105 ms opening and 73 → 55 ms returning. Profile took 66 → about 50 ms opening. Both showed content during entry. First Status presentation blocked main for 801 → 546 ms and dismissal took 275 ms in the revised run. The baseline repeat Status result is a separate warm trial.
- **Back and scroll.** In each trial the exact starting offset returned after Harbor and group details. The offsets were 793.3 pt on baseline and 842.0 pt on the final run. No reload flash. Returning from Harbor, response improved 235 → 186 ms and peak JS 183 → 75 ms. The return from details still took 85 ms on JS.
- **Rapid input.** Five warm tab taps ended on Home without visible late pushes. Peak main was 35 → 34 ms and JS 21 → 33 ms. The rapid DM entry and early Back returned home with peak JS 200 → 138 ms. The second tap landed during the DM transition and did not switch workspaces. A later Back tap at Home had no target. This sequence cannot establish uninterrupted input. Separately, rapid switching through cold Settings still stalled main for 469 → 445 ms.

[Thread, profile, sheet, scroll return and rapid taps](clips/estimate-other.mp4)

## Changes visible to a user

- On iOS, the real conversation header and composer can appear before the unread query finishes. While channel metadata is missing, the full-screen spinner becomes a static title, message and composer outline. Once the chat is known, only the message area gets a skeleton during a cold fill. Indexed chat positioning also uses the skeleton in place of the centered spinner. The skeleton ignores touches.
- A valid read snapshot and matching cached newest page can supply messages on mount. Reopening at the newest row no longer deliberately hides the iOS list behind a spinner through positioning. The focus read still owns the unread divider and read receipts. No change to pagination, search targets or navigation animations is intended.
- No screen retention, library, native module or shipped profiling code was added. The plain-message split reuses work from the web performance branch. Shared row and bot-query changes also run outside iOS. All list sizing, early channel reads and skeleton changes are iOS-specific.

## Memory and abandoned work

The added retention budget is zero mounted screens and zero separately cached message pages. Read at most one matching initial page from the existing query cache, keyed by channel, mode, cursor and count. The metadata read starts only for the chosen destination and shares its exact query key. No scan of visible channels or pending prefetch queue. A local read already issued can finish after Back. Invalidated unread data cannot seed the preview. Existing inactive queries normally become collectible after five minutes. The existing per-mount page keys can coexist in that window.

With the app already warm, four loops of DM, Untitled, Basic Group, Harbor and Back ended at Home with sampled process footprints of 229.4, 222.8, 224.2 and 234.6 MiB. Peak was 238.2 MiB. The sample covers 32 navigation taps in about a minute. It does not demonstrate long-term stability across many distinct channels or garbage collection cycles.

## Decisions before this can meet the targets

1. **Conversation mounting.** The cache can supply rows to the first React render but cannot present them before Fabric commits and the list lays out. The last Harbor profile still had synchronous root rendering in 83 of 116 active stacks. To guarantee a populated first native frame, evaluate retaining already laid-out conversation views or moving the initial viewport into native code. For a retention experiment, cap it at two inactive conversations and 32 MiB total, evict least recently used first, drop on memory pressure, logout or permission changes, and revalidate anchors. That changes navigation lifecycle, draft handling and subscription ownership.
2. **First Settings and Status presentations.** The lazy SwiftUI form and hosted rows need a native rendering decision. Compare a lightweight native list with a staged form mount. Moving the same synchronous work to idle can interrupt later input. Isolate Status presentation and first keyboard focus with Instruments before changing autofocus or the sheet implementation. Delayed focus changes interaction behavior.
3. **Back and overlapping taps.** Some panel and Back taps still lacked detectable immediate feedback. Decide how a native push should handle intent changes during a transition. Coalescing, reversing and queuing taps have different visible outcomes. Keep the current native stack behavior until that decision. No wrong-context messages were seen in these replays.
4. **Measurement.** Repair the local Instruments service and repeat Hangs and Time Profiler on the same build. The run-loop probe, macOS sampling, Hermes stacks and video cannot certify the requested thresholds or next-frame input. Validate with a physical device, long histories, media, live unread changes, permission changes, interrupted gestures and memory pressure before release.

## Verification and guards

- Replayed all six flows on the local Release simulator, inspected sampled frames and manually checked navigation again with the measurement probe removed. Test data stayed on disposable local ships. No Android or browser E2E run. Browser tests cannot measure the iOS viewport and UIKit transitions.
- TypeScript passed in shared, app, mobile and web. Repository formatting passed. Oxlint on changed TypeScript files found zero errors and 68 warnings. None were on added lines. Vitest passed 2,711 app, 1,341 shared and 59 web tests, with three app tests skipped. Mobile Jest passed 225 tests across 18 suites. App.test.tsx failed to load ExpoSpeechRecognition on both this branch and unmodified develop. No Jest workaround is included.
- Added tests for missing, invalidated and wrong-channel unread snapshots and visibility of a docked newest page without advancing animation frames. Retain the existing anchor and composer tests. Add a simulator check for spinners, blank frames, one-frame position corrections and exact scroll restoration. Track tail JS and main-thread stalls per route and replay overlapping taps with cold and warm Settings separately.
