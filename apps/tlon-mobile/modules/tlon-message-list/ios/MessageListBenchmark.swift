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
