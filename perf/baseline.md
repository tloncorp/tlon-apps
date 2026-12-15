# iOS navigation baseline

Measured 14 December 2026 on develop `9edfa38245`. [Reopen a DM, a workspace and Harbor](clips/base.mp4) · [Per-tap data](runs/base.csv).

## Setup

- iPhone 17, iOS 26.5 (23F77), 402 × 874 points at 3×, simulator E774313D-7810-4B87-9DD7-96BF985B9608. No devices were booted initially. Used the same simulator throughout.
- Mac mini M1, 8 GB, Xcode 26.6 (17F113), Landscape Release arm64, RN 0.88, production Metro bundle compiled with Hermes `-O`. Simulator signing with the app's own entitlements. CocoaPods locally resolved the two existing note modules missing from develop's lockfile. No dependency or lockfile changes in this pass.
- Disposable local Rube ships on the same Mac. As the owner of Basic Group, open Chat (45 numbered messages and Weekend plans with two replies), Harbor (32) and Park (10). Also open Untitled workspace (9) and the DM with ~ten (12). Text of varying length, no heavy media. Cold means first open in this process. The separate first-use trials also start without a previous visit on this install. SQLite can contain synced data in both cases.
- For the paired runs, restart and allow startup to settle. Open DM, back, second group, back, Basic Group, Harbor shortcut, back, replies, back, channel list, Park, back three times. Repeat in the same process. Separately open Activity, Settings, Home twice, then alternate tabs five times at about 180 ms intervals. Also tap the DM author's avatar, open and dismiss Status, go back, and navigate away from the middle of Chat and back. Use the same build, fixture, tap order and delay for each comparison. Use timings only for comparisons on this simulator.

## Results

Milliseconds from touch down. Response includes the pressed appearance. Settle includes the hold and the native animation. Main and JS are the longest observed busy intervals. Rows are individual trials. The CSV includes additional trials, both return directions and counts. Treat small differences as noise.

| Flow and trial | Response | Settle | Main | JS | What appeared before content |
| --- | ---: | ---: | ---: | ---: | --- |
| DM first use | 12 | 647 | 121 | 237 | White incoming view, then messages |
| DM repeat | 16 | 636 | 61 | 163 | White view, then header and centered spinner |
| Harbor shortcut first use | 13 | 768 | 104 | 370 | Empty incoming channel before posts |
| Harbor repeat | 14 | 654 | 81 | 323 | Blank, then spinner over hidden messages |
| Park from channel list, first use | 137 | 609 | 59 | 121 | Loading conversation before messages |
| Park repeat | 146 | 602 | 64 | 176 | Empty view and spinner |
| Basic Group first use | 4 | 661 | 124 | 318 | No header initially, then spinner |
| Basic Group repeat | 13 | 657 | 79 | 273 | Blank, then spinner |
| Second group repeat | 10 | 647 | 53 | 185 | Blank, then spinner |
| Activity first / return | 244 / 52 | 341 / 335 | 49 / 20 | 27 / 26 | No reload flash on return |
| Settings first / return | 57 / 51 | 1035 / 330 | 661 / 39 | 295 / 15 | Frozen transition on first visit |
| Home return | 49 | 299 | 25 | 27 | Existing list |
| Thread / back | 21 / 178 | 691 / 575 | 50 / 36 | 131 / 73 | Replies visible during slide, no spinner seen |
| Profile / back | 229 / 86 | 681 / 571 | 38 / 31 | 66 / 44 | No spinner seen |
| Status sheet first | 20 | 1141 | 801 | 53 | Field appeared after a long pause |
| Status sheet repeat / dismiss | 36 / 158 | 604 / 271 | 129 / 72 | 20 / <9 | Field visible, pause as keyboard activates |
| Back from Harbor while scrolled | 235 | 644 | 111 | 183 | Chat restored at 793.3 pt, no reload |
| Five rapid warm tab taps | 1–33 | 313 last | 35 | 21 | No wrong destination observed |
| Rapid DM, list tap, early back | — | — | 40 | 200 | No video for this trial. Returned home |
| Rapid cold Settings amid tab taps | — | — | 469 | 61 | Native stall spans three inputs |

## How to read the evidence

AXe 2.3.0 sent down and up separately on the simulator. A local measurement library in the test process timestamped UIKit touches, CADisplayLink callbacks and run-loop activity on the main and React JS threads. It logged awake intervals over 9 ms and 8 ms timer gaps over 18 ms. A zero in those columns means below the recording threshold. A run-loop interval can contain several tasks and scheduler delay. It is a responsiveness proxy. Cross-boundary stalls appear in both affected windows. Gaps and busy intervals overlap. Do not add them.

`simctl io recordVideo` captured variable-rate H.264. Two off-trial color pulses aligned presentation timestamps to the touch clock with one nominal frame allowed for presentation. At 134 × 292, excluding the status bar, response is the first frame with over 18 significantly changed pixels, settle is the first frame after the last one differing from the end state by over 125 pixels. Visual inspection checked content and spinners separately. These thresholds can miss a small press or pick up incidental movement. Sparse frames and alignment uncertainty of at least a display interval preclude proving next-frame response. Missing cells mean unrecorded or indeterminate. Frame indices are zero-based in each original recording, before clipping.

On the repeat run the incoming DM showed loading until about frame 22, Untitled until 129, Basic Group until 268, Harbor until 323 and Park until 658. Those frames are about 421, 352, 547, 639 and 417 ms after touch down. The clips use original presentation timing resampled at 60 fps. The unrecorded cold replay provides a check on recording overhead.

The first Status run missed a dismissal tap while the sheet was animating. Only the three confirmed touch targets through opening Status are included from that trial (firstSheet). The profile trial includes a repeat opening and successful dismissal.

Separate Hermes sampling at 500 Hz used composed Metro and Hermes source maps. Xcode's Time Profiler with Hangs could identify the target but failed to connect to DTServiceHub. Host attach also failed. There is no usable Instruments trace. Used macOS `sample` on the simulator process for native attribution. Kept profiling trials separate from the table. No debugger, probe, new runtime dependency or production telemetry ships with these changes.
