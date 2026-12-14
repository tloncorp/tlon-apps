# Navigation findings

Ranked by effect on these six flows. Times and frame identifiers come from the [baseline](baseline.md). Effort estimates refer to implementation scope.

| Priority | Flow and symptom | Cause and evidence | Effort |
| --- | --- | --- | --- |
| 1 | Opening channels, groups and DMs blocks JS even on a repeat | Harbor took 323 ms on JS. In a separate Harbor Hermes sample 175 of 191 non-idle stacks included React Fabric, 136 synchronous root render, 49 dbHooks and 27 storageItem. These overlap. StaticChatMessage mounted bot and action queries for plain text. ChatMessage and each iOS menu observed the same bot list independently. | Small per observer family |
| 2 | A warm channel slides in empty, then shows a spinner | ChannelScreen starts every mount with no unread snapshot and gates the whole screen on an async read. The query cache already has matching first pages. PostList then uses zero opacity and Scroller overlays a spinner through two animation frames and exact positioning. See repeat Harbor frames 299–322. | Medium. Preserve unread and selected-post anchors |
| 3 | Cold Settings can block subsequent tab taps | The native tab is lazy. The first iOS SettingsList mounts an Expo SwiftUI Form. Hermes found 21 of 51 active Settings samples in getViewConfig. A native sample reproduced a 645 ms busy interval with SwiftUI view-list construction, graph updates and collection layout. Warm Settings took 39 ms on main. | Medium for reducing mount work. Large for a replacement renderer |
| 4 | Back from a scrolled channel feels late | Chat retained its exact offset on both returns. JS ran for 183 ms on one return. The channel beneath the new screen stays subscribed. Returning re-runs focus work and renders the visible rows. The back control did not produce a detectable large pixel change until 235 ms. | Medium |
| 5 | First load has no structure while channel data resolves | ChannelScreen returns a full-screen loader before it can use the title. During initial fill it also withholds the rows. DM first use and Park from the panel both reproduced it. | Small for a skeleton, medium for sharing header data |
| 6 | Status sheet and profile pauses | Profile showed a 66 ms JS interval. First Status presentation took 801 ms on main. A repeat had a 129 ms interval. No reload on dismissal. The precise share of system keyboard work is unverified. | Requires native isolation |
| 7 | Rapid input collides with the first expensive mount | Three down/up pairs overlapped the same 469 ms main interval when Settings was still cold. Five warm tab taps ended at Home with no observed backlog. | Address the cold mount before considering navigator changes |

## Plain messages

Reused the plain-message path and group-agent persistence from the web performance branch at `ba31a3dc98`. Interactive blocks, browser links and failed edits keep their existing controls. Agent discovery runs once in the group scroller, including conversations consisting only of text.

[Before](clips/base.mp4) · [After](clips/rows.mp4) · [Before timings](runs/base.csv) · [After timings](runs/rows.csv)

On repeat, peak JS went from 163 to 157 ms for the DM, 273 to 207 for Basic Group and 323 to 294 for Harbor. On first open after process restart, Harbor went from 304 to 254 ms and the DM from 198 to 208. This did not remove the spinner. No new cache.

## Share the bot query

A channel and thread already observe the user's bot ships. Reuse that result in each row and its menu. The old channel-less availability check always returned true, but still attached two query observers. A message with the iOS menu now adds zero bot-list observers instead of three. The evidence uses the same first eight actions with shorter pauses, omitting the thread and panel detours after returning from Harbor.

[Before](clips/rows.mp4) · [After](clips/lens.mp4) · [After timings](runs/lens.csv)

Repeat DM and Harbor peak JS fell from 157 to 140 ms and 294 to 259 ms. Basic Group rose from 207 to 238 ms. Cold DM and Harbor improved from 208 to 174 ms and 254 to 229 ms. These single comparisons do not establish a group speedup.

## Start the newest page from cache

A temporary diagnostic build logged the first render of the four revisited channels. All four had channel data and a valid cached unread result. With that snapshot, the existing React Query placeholder supplied 12, 9, 46 and 32 posts respectively on the first render, before the focus read finished. No extra page cache. Invalidated, missing, unread and selected-post entries still wait for the authoritative read. Focus still gates marking as read.

The focused docked iOS viewport holds the end during growth, so the newest page can start exact positioning on load without two more frame callbacks. Indexed anchors still wait. The docked-list test checks visibility before advancing the frame clock.

[Before](clips/lens.mp4) · [After](clips/warm.mp4) · [After timings](runs/warm.csv)

Approximate first visible messages in the repeat recording went from 348 to 299 ms in the DM, 508 to 397 in Basic Group and 584 to 499 in Harbor. Harbor's full transition took longer, 634 to 807 ms. A cached first React render still leaves native frames empty while the list measures. JS peaks on those opens went from 140, 238 and 259 to 136, 215 and 226 ms.

## Mount the visible end first

LegendList starts at zero height on Fabric without an estimate. An initial window estimate and 50-point buffer let a docked newest-page list start with visible messages. The first drag still expands to 750 points. The second trial also lets the existing native bottom alignment show measured rows through end positioning, without the blocking spinner. Selected and unread anchors keep the positioning gate.

| Trial | Repeat DM JS | Basic Group JS | Harbor JS | Approximate first Harbor text |
| --- | ---: | ---: | ---: | ---: |
| [Previous](clips/warm.mp4) | 136 | 215 | 226 | 499 |
| [Viewport and buffer](clips/size.mp4) | 154 | 210 | 185 | 408 |
| [Visible during layout](clips/open.mp4) | 138 | 197 | 213 | 390 |

[Viewport timings](runs/size.csv) · [Visibility timings](runs/open.csv)

In the last trial the repeat DM and group displayed text at about 267 and 372 ms. No centered spinner was visible on these newest-page opens. There were still white frames on the incoming surface. First process visits varied substantially, including a 389 ms JS interval in Harbor. The full transition was still slower than baseline on the shortcut. The timings favor earlier content, without a consistent reduction in JS cost on first use.

## Start the local channel read on selection

The iOS tap starts the destination's existing query without waiting. Once the channel is available, the chat header and composer can mount while the unread snapshot resolves. A static, non-interactive skeleton covers the missing rows. This also replaces the iOS conversation spinner during indexed positioning. The existing read, mark-as-read and anchor gates still apply.

[Before](clips/open.mp4) · [Initial attempt](clips/shell-first.mp4) · [First openings and Park](clips/ready-first.mp4) · [Reopens](clips/ready.mp4) · [Initial timings](runs/shell.csv) · [Revised timings](runs/ready.csv)

The initial attempt withdrew the skeleton when SQL returned. That was early enough to leave a header over a white list. Keeping it until list readiness produced visible message outlines on first opens of Untitled, Basic Group, Harbor and Park. The DM skipped straight from white to text. On repeat all five went directly to messages after an unfilled incoming surface, with no visible spinner. Peak JS in the DM, group and Harbor went from 138, 197 and 213 ms before the change to 139, 199 and 212 in the initial attempt and 128, 195 and 207 in the revised one. First repeat text was about 281, 349 and 366 ms after touch down. Frame 790 in the revised repeat shows a short list briefly at the wrong offset in Park. The next frame has the correct bottom alignment.

## Size the initial text rows

The 46-message Chat scroll view measured 2,545.7 pt, about 55 pt per message including insets. LegendList started at 120 pt per row, so the estimated height of ten Park messages was greater than the screen. The measured list fit with space to spare. Frame 790 showed only the last few rows, then frame 791 jumped to the full list. Use 56 pt on docked iOS newest-page opens. Keep 120 pt for other lists and exact jumps. This estimate needs a further trial with media-heavy conversations.

[Before](clips/ready-first.mp4) · [After](clips/estimate-first.mp4) · [Reopens](clips/estimate.mp4) · [Timings](runs/estimate.csv)

Park showed the entire short list from frame 727 in the repeat trial. The one-frame correction did not recur. First stable Park text went from 274 to 252 ms. Repeat JS peaks went from 128 to 126 ms for DM, 195 to 178 for Basic Group, 207 to 192 for Harbor and 165 to 168 for Park. A separate Harbor Hermes pass had 103 of 116 non-idle stacks in React Fabric, 83 in synchronous root rendering, 25 in dbHooks and 15 in storageItem. The initial render still dominates.

## Native presentation

On a separate cold Status trial the main-thread interval was 623 ms. The three-second native sample included 31 stacks in UIKeyboardSceneDelegate input-view pinning, 19 setting input views and 21 laying out a SwiftUI hosting view. The stacks overlap and cover only part of the pause. This implicates first presentation and focus work, without isolating a single blocking call. Returning to the previous context kept the profile in place.
