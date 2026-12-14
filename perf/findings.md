# Navigation findings

Ranked by effect on these six flows. Times and frame identifiers come from the [baseline](baseline.md). Effort estimates refer to implementation scope.

| Priority | Flow and symptom | Cause and evidence | Effort |
| --- | --- | --- | --- |
| 1 | Opening channels, groups and DMs blocks JS even on a repeat | Harbor took 323 ms on JS. In a separate Harbor Hermes sample 175 of 191 non-idle stacks included React Fabric, 136 synchronous root render, 49 dbHooks and 27 storageItem. These overlap. StaticChatMessage mounted bot and action queries for plain text. ChatMessage and each iOS menu observed the same bot list independently. | Small per observer family |
| 2 | A warm channel slides in empty, then shows a spinner | ChannelScreen starts every mount with no unread snapshot and gates the whole screen on an async read. The query cache already has matching first pages. PostList then uses zero opacity and Scroller overlays a spinner through two animation frames and exact positioning. See repeat Harbor frames 299–322. | Medium. Preserve unread and selected-post anchors |
| 3 | Cold Settings can block subsequent tab taps | The native tab is lazy. The first iOS SettingsList mounts an Expo SwiftUI Form. Hermes found 21 of 51 active Settings samples in getViewConfig. A native sample reproduced a 645 ms busy interval with SwiftUI view-list construction, graph updates and collection layout. Warm Settings took 39 ms on main. | Medium for reducing mount work. Large for a replacement renderer |
| 4 | Back from a scrolled channel feels late | Chat retained its exact offset on both returns. JS ran for 183 ms on one return. The channel beneath the new screen stays subscribed. Returning re-runs focus work and renders the visible rows. The back control did not produce a detectable large pixel change until 235 ms. | Medium |
| 5 | First load has no structure while channel data resolves | ChannelScreen returns a full-screen loader before it can use the title. During initial fill it also withholds the rows. DM first use and Park from the panel both reproduced it. | Small for a skeleton, medium for sharing header data |
| 6 | Status sheet and profile pauses | Profile showed a 66 ms JS interval. Status had a 129 ms main interval around presentation and keyboard activation. No reload on dismissal. The precise share of system keyboard work is unverified. | Requires native isolation |
| 7 | Rapid input collides with the first expensive mount | Three down/up pairs overlapped the same 469 ms main interval when Settings was still cold. Five warm tab taps ended at Home with no observed backlog. | Address the cold mount before considering navigator changes |

## Plain messages

Reused the plain-message path and group-agent persistence from the web performance branch at `ba31a3dc98`. Interactive blocks, browser links and failed edits keep their existing controls. Agent discovery runs once in the group scroller, including conversations consisting only of text.

[Before](clips/base.mp4) · [After](clips/rows.mp4) · [Before timings](runs/base.csv) · [After timings](runs/rows.csv)

On repeat, peak JS went from 163 to 157 ms for the DM, 273 to 207 for Basic Group and 323 to 294 for Harbor. On first open after process restart, Harbor went from 304 to 254 ms and the DM from 198 to 208. This did not remove the spinner. No new cache.

## Share the bot query

A channel and thread already observe the user's bot ships. Reuse that result in each row and its menu. The old channel-less availability check always returned true, but still attached two query observers. A message with the iOS menu now adds zero bot-list observers instead of three. The evidence uses the same first eight actions with shorter pauses, omitting the thread and panel detours after returning from Harbor.

[Before](clips/rows.mp4) · [After](clips/lens.mp4) · [After timings](runs/lens.csv)

Repeat DM and Harbor peak JS fell from 157 to 140 ms and 294 to 259 ms. Basic Group rose from 207 to 238 ms. Cold DM and Harbor improved from 208 to 174 ms and 254 to 229 ms. These single comparisons do not establish a group speedup.
