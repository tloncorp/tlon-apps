import QuartzCore
import UIKit

/// Moves a scroll view at a steady speed, one display frame at a time, and
/// counts frames that arrived late. Measures what scrolling costs on a device
/// without a finger on the screen: rows drawn and pages landing during motion.
final class MessageListBenchmark: NSObject {
    private weak var scrollView: UIScrollView?
    private let speed: CGFloat
    private let duration: CFTimeInterval
    private let offsetRange: () -> ClosedRange<CGFloat>
    private let completion: ([String: Any]) -> Void
    private var link: CADisplayLink?
    private var start: CFTimeInterval = 0
    private var last: CFTimeInterval = 0
    private var frames = 0
    private var lateFrames = 0
    private var missedFrames = 0
    private var worstMs: Double = 0
    private var framesAtEdge = 0
    private var distance: CGFloat = 0

    init(
        scrollView: UIScrollView,
        speed: CGFloat,
        duration: CFTimeInterval,
        offsetRange: @escaping () -> ClosedRange<CGFloat>,
        completion: @escaping ([String: Any]) -> Void
    ) {
        self.scrollView = scrollView
        self.speed = speed
        self.duration = duration
        self.offsetRange = offsetRange
        self.completion = completion
    }

    func run() {
        let link = CADisplayLink(target: self, selector: #selector(tick(_:)))
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    func cancel() {
        finish()
    }

    @objc private func tick(_ link: CADisplayLink) {
        guard let scrollView else {
            finish()
            return
        }
        if start == 0 {
            start = link.timestamp
            last = link.timestamp
            return
        }
        let interval = link.timestamp - last
        last = link.timestamp
        frames += 1
        let expected = link.duration
        if interval > expected * 1.5 {
            lateFrames += 1
            missedFrames += max(0, Int((interval / expected).rounded()) - 1)
        }
        worstMs = max(worstMs, interval * 1000)

        let range = offsetRange()
        let current = scrollView.contentOffset.y
        let target = min(max(current + speed * CGFloat(interval), range.lowerBound), range.upperBound)
        if target == current {
            framesAtEdge += 1
        }
        distance += abs(target - current)
        scrollView.contentOffset = CGPoint(x: scrollView.contentOffset.x, y: target)

        if link.timestamp - start >= duration {
            finish()
        }
    }

    private func finish() {
        guard let link else { return }
        link.invalidate()
        self.link = nil
        let refreshRate = link.duration > 0 ? (1 / link.duration).rounded() : 0
        completion([
            "frames": frames,
            "lateFrames": lateFrames,
            "missedFrames": missedFrames,
            "worstFrameMs": worstMs,
            "framesAtEdge": framesAtEdge,
            "distance": distance,
            "refreshRate": refreshRate,
        ])
    }
}

/// Watches what the reader sees, one display frame at a time: how far the
/// rows on screen moved and what moved them (a finger, momentum, an
/// animation, or nothing), and frames that came late. A diagnostic, started
/// and read through the module.
final class MessageListProbe: NSObject {
    struct Sample {
        /// Rows on screen, with their top in the list's visible area.
        var rows: [String: CGFloat]
        var offset: CGFloat
        var inRange: Bool
        var tracking: Bool
        var decelerating: Bool
        var animating: Bool
        var fingerY: CGFloat
        /// Cells drawn over one another, and cells with an animation running.
        var overlaps: [String] = []
        var animatedCells: [String] = []
    }

    static let views = NSHashTable<TlonMessageListView>.weakObjects()
    private static var active: MessageListProbe?

    static func start() {
        active?.link?.invalidate()
        let probe = MessageListProbe()
        active = probe
        let link = CADisplayLink(target: probe, selector: #selector(tick(_:)))
        link.add(to: .main, forMode: .common)
        probe.link = link
    }

    static func stop() -> String {
        guard let probe = active else { return "{}" }
        active = nil
        probe.link?.invalidate()
        let data = try? JSONSerialization.data(withJSONObject: probe.result(), options: [.sortedKeys])
        return data.flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
    }

    /// What the list did this frame (an update and its reason), attached to
    /// whatever the frame shows.
    static func note(_ text: String) {
        active?.notes.append(text)
    }

    private var link: CADisplayLink?
    private var start: CFTimeInterval = 0
    private var last: CFTimeInterval = 0
    private var previous: Sample?
    private var previousVelocity: CGFloat?
    private var notes: [String] = []
    private var lastNotes: [String] = []
    /// How far the rows have moved, less how far the finger has, this drag.
    private var dragError: CGFloat = 0
    private var dragErrorFrames = 0
    private var frames: [String: Int] = [:]
    private var missed: [String: Int] = [:]
    private var events: [[String: Any]] = []
    private var trace: [[Any]] = []

    private func state(_ sample: Sample) -> String {
        if sample.tracking { return "drag" }
        if sample.decelerating { return "momentum" }
        if sample.animating { return "animating" }
        return "rest"
    }

    @objc private func tick(_ link: CADisplayLink) {
        guard let view = Self.views.allObjects.first(where: { $0.window != nil }) else { return }
        let sample = view.probeSample()
        if start == 0 {
            start = link.timestamp
            last = link.timestamp
            previous = sample
            return
        }
        let t = Int(((link.timestamp - start) * 1000).rounded())
        let dt = link.timestamp - last
        last = link.timestamp
        let kind = state(sample)
        frames[kind, default: 0] += 1
        // An update can show in the frame after the one it ran before.
        let frameNotes = lastNotes + notes
        lastNotes = notes
        notes = []
        if !sample.overlaps.isEmpty {
            record(["t": t, "kind": "overlap", "state": kind, "rows": sample.overlaps, "notes": frameNotes])
        }
        if !sample.animatedCells.isEmpty {
            record(["t": t, "kind": "cellAnimation", "state": kind, "rows": sample.animatedCells, "notes": frameNotes])
        }
        if dt > link.duration * 1.5 {
            let count = max(1, Int((dt / link.duration).rounded()) - 1)
            missed[kind, default: 0] += count
            record(["t": t, "kind": "late", "state": kind, "missed": count, "ms": Int(dt * 1000), "notes": frameNotes])
        }
        defer { previous = sample }
        guard let previous else { return }
        var moves: [CGFloat] = []
        for (key, y) in sample.rows {
            if let before = previous.rows[key] {
                moves.append(y - before)
            }
        }
        guard !moves.isEmpty else {
            if !sample.rows.isEmpty, !previous.rows.isEmpty {
                record(["t": t, "kind": "noCommonRows", "state": kind, "notes": frameNotes])
            }
            return
        }
        moves.sort()
        let dy = moves[moves.count / 2]
        let spread = moves[moves.count - 1] - moves[0]
        trace.append([t, kind, Double(sample.offset), Double(dy)])
        if trace.count > 3000 { trace.removeFirst(1000) }
        if spread > 1 {
            record(["t": t, "kind": "rowsMovedApart", "state": kind, "spread": Double(spread), "dy": Double(dy), "notes": frameNotes])
        }
        let velocity = dt > 0 ? dy / CGFloat(dt) : 0
        defer { previousVelocity = velocity }
        let bothInRange = sample.inRange && previous.inRange
        switch kind {
        case "drag":
            // Injected touches and the display tick at different rates, so
            // a frame can see the finger move before the list does; what
            // adds up over frames is a list moving off the finger.
            let expected = sample.fingerY - previous.fingerY
            if bothInRange, previous.tracking {
                dragError += dy - expected
                dragErrorFrames = abs(dragError) > 2 ? dragErrorFrames + 1 : 0
                if dragErrorFrames >= 3 {
                    record(["t": t, "kind": "offFinger", "state": kind, "dy": Double(dy), "expected": Double(expected), "error": Double(dragError), "notes": frameNotes])
                    dragError = 0
                    dragErrorFrames = 0
                }
            } else {
                dragError = 0
                dragErrorFrames = 0
            }
        case "rest":
            if abs(dy) > 0.5, !previous.animating {
                record(["t": t, "kind": "movedAtRest", "state": kind, "dy": Double(dy), "notes": frameNotes])
            }
        default:
            // Momentum and animations change speed smoothly; a step in speed
            // far beyond the last frame's is a jump.
            if bothInRange, let before = previousVelocity, state(previous) == kind {
                let change = abs(velocity - before)
                if change > max(900, abs(before) * 0.6) {
                    record(["t": t, "kind": "speedStep", "state": kind, "dy": Double(dy), "v": Double(velocity), "vBefore": Double(before), "notes": frameNotes])
                }
            }
        }
        if !frameNotes.isEmpty, abs(dy) > 0.5, kind == "rest" || kind == "animating" {
            record(["t": t, "kind": "moveWithUpdate", "state": kind, "dy": Double(dy), "notes": frameNotes])
        }
    }

    private func record(_ event: [String: Any]) {
        if events.count < 800 { events.append(event) }
    }

    private func result() -> [String: Any] {
        ["frames": frames, "missed": missed, "events": events, "trace": Array(trace.suffix(1500))]
    }
}
