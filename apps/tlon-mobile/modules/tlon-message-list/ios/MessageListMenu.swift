import ExpoModulesCore
import TlonMessageContextMenu
import UIKit

/// The menu JS sends for a row: MessageContextMenu's props, as a record.
struct MessageListMenuRecord: Record {
    @Field var actions: [TlonMessageMenuAction] = []
    @Field var reactions: [TlonMessageMenuReaction] = []
    @Field var moreReactionsToken: String? = nil
    @Field var alignment: String = "leading"
    @Field var previewBackgroundColor: UIColor = .secondarySystemBackground
    @Field var menuBackgroundColor: UIColor = .secondarySystemBackground
    @Field var menuForegroundColor: UIColor = .label
    @Field var menuDestructiveColor: UIColor = .systemRed
}

/// MessageContextMenu for native rows: the same press, timing and menu as
/// TlonMessageContextMenuView, with the row's cell as the source. The menu's
/// actions come from JS, which is asked for them when a press is held.
final class MessageListMenu: NSObject, UIGestureRecognizerDelegate {
    private enum Animation {
        static let pressIndicationDelay: TimeInterval = 0.25
        static let menuDelay: TimeInterval = 0.47
        static let pressDuration: TimeInterval = 0.22
        static let pressScale: CGFloat = 0.985
        static let pressAlpha: CGFloat = 0.92
        static let pressRestoreDuration: TimeInterval = 0.18
    }

    /// The row and cell under a point in the collection view.
    var rowAt: ((CGPoint) -> (key: String, cell: MessageListCell)?)?
    /// Asks JS for a row's menu ("menu"), or its reactions ("reactions").
    var request: ((_ key: String, _ kind: String) -> Void)?
    var onSelect: ((_ key: String, _ selection: [String: String]) -> Void)?

    private weak var collectionView: UICollectionView?
    /// The held row, waiting for its menu from JS.
    private var pending: (key: String, cell: MessageListCell)?
    private weak var presentation: TlonMessageMenuPresentationView?
    private var gestureActive = false
    private var initialLocation: CGPoint?
    private var exitedDeadZone = false
    private var indication: (cell: MessageListCell, transform: CGAffineTransform, alpha: CGFloat, restingFrame: CGRect?)?
    // Keep activation strict so a slow scroll does not become a long press.
    private let allowableMovement: CGFloat = 10
    private let deadZoneRadius: CGFloat = 40

    private lazy var pressIndication: UILongPressGestureRecognizer = {
        let recognizer = UILongPressGestureRecognizer(target: self, action: #selector(handlePressIndication(_:)))
        recognizer.minimumPressDuration = Animation.pressIndicationDelay
        recognizer.allowableMovement = allowableMovement
        recognizer.cancelsTouchesInView = false
        recognizer.delegate = self
        return recognizer
    }()

    private lazy var longPress: UILongPressGestureRecognizer = {
        let recognizer = UILongPressGestureRecognizer(target: self, action: #selector(handleLongPress(_:)))
        recognizer.minimumPressDuration = Animation.menuDelay
        recognizer.allowableMovement = allowableMovement
        recognizer.cancelsTouchesInView = true
        recognizer.delegate = self
        return recognizer
    }()

    func install(on collectionView: UICollectionView, tap: UITapGestureRecognizer) {
        self.collectionView = collectionView
        collectionView.addGestureRecognizer(pressIndication)
        collectionView.addGestureRecognizer(longPress)
        // A held press opens the menu instead of pressing what is under it.
        tap.require(toFail: longPress)
    }

    /// Asks for a row's menu without a press, as VoiceOver's action does.
    func requestMenu(key: String, cell: MessageListCell) {
        guard presentation == nil else { return }
        pending = (key, cell)
        request?(key, "menu")
    }

    /// Shows the menu JS sent for `key`, if that row is still held or waiting.
    func present(key: String, menu: MessageListMenuRecord) -> Bool {
        guard let pending, pending.key == key, let window = pending.cell.window, !menu.actions.isEmpty else {
            endIndication(animated: true)
            self.pending = nil
            return false
        }
        self.pending = nil
        let presentation = TlonMessageMenuPresentationView(
            sourceView: pending.cell,
            restingSourceFrame: indication?.restingFrame,
            actions: menu.actions,
            reactions: menu.reactions,
            moreReactionsToken: menu.moreReactionsToken,
            alignment: menu.alignment == "trailing" ? .trailing : .leading,
            previewBackgroundColor: menu.previewBackgroundColor,
            menuColors: TlonMessageMenuColors(
                background: menu.menuBackgroundColor,
                foreground: menu.menuForegroundColor,
                destructive: menu.menuDestructiveColor
            )
        ) { [weak self] selection in
            guard let self else { return }
            self.presentation = nil
            resetGesture()
            if let selection {
                onSelect?(key, selection.eventPayload)
            }
        }
        // Captured while pressed, then the row is put back under its preview.
        endIndication(animated: false)
        self.presentation = presentation
        let feedback = UIImpactFeedbackGenerator(style: .medium)
        feedback.prepare()
        feedback.impactOccurred(intensity: 0.8)
        presentation.present(in: window)
        return true
    }

    func dismiss() {
        presentation?.dismiss()
        pending = nil
        endIndication(animated: false)
    }

    @objc private func handlePressIndication(_ recognizer: UILongPressGestureRecognizer) {
        switch recognizer.state {
        case .began:
            beginIndication(at: recognizer.location(in: collectionView))
        case .ended, .cancelled, .failed:
            if presentation == nil, pending == nil {
                endIndication(animated: true)
            }
        default:
            break
        }
    }

    @objc private func handleLongPress(_ recognizer: UILongPressGestureRecognizer) {
        let window = collectionView?.window
        switch recognizer.state {
        case .began:
            guard presentation == nil, let point = Optional(recognizer.location(in: collectionView)),
                  let row = rowAt?(point)
            else { return }
            // A reaction chip's long press shows who reacted (ReactionsDisplay).
            let target = row.cell.tapTarget(at: collectionView.map { row.cell.convert(point, from: $0) } ?? point)
            if target?.hasPrefix("row:reaction:") == true {
                endIndication(animated: true)
                request?(row.key, "reactions")
                return
            }
            gestureActive = true
            initialLocation = window.map { recognizer.location(in: $0) }
            exitedDeadZone = false
            pending = row
            request?(row.key, "menu")
        case .changed:
            guard let window, let initialLocation else { return }
            let location = recognizer.location(in: window)
            if !exitedDeadZone {
                exitedDeadZone = hypot(location.x - initialLocation.x, location.y - initialLocation.y) >= deadZoneRadius
            }
            presentation?.updateGesture(at: location, isSelecting: exitedDeadZone)
        case .ended:
            if let window {
                presentation?.finishGesture(at: recognizer.location(in: window), shouldSelect: exitedDeadZone)
            }
            gestureActive = false
            resetGesture()
        case .cancelled, .failed:
            presentation?.dismiss()
            pending = nil
            endIndication(animated: true)
            resetGesture()
        default:
            break
        }
    }

    private func resetGesture() {
        initialLocation = nil
        exitedDeadZone = false
    }

    private func beginIndication(at point: CGPoint) {
        guard presentation == nil, indication == nil, !UIAccessibility.isReduceMotionEnabled,
              let row = rowAt?(point)
        else { return }
        let target = collectionView.map { row.cell.tapTarget(at: row.cell.convert(point, from: $0)) } ?? nil
        if target?.hasPrefix("row:reaction:") == true { return }
        let cell = row.cell
        indication = (cell, cell.transform, cell.alpha, cell.window.map { cell.convert(cell.bounds, to: $0) })
        UIView.animate(
            withDuration: Animation.pressDuration,
            delay: 0,
            options: [.beginFromCurrentState, .allowUserInteraction, .curveEaseOut]
        ) {
            cell.transform = cell.transform.scaledBy(x: Animation.pressScale, y: Animation.pressScale)
            cell.alpha *= Animation.pressAlpha
        }
    }

    private func endIndication(animated: Bool) {
        guard let indication else { return }
        self.indication = nil
        let cell = indication.cell
        if !animated {
            cell.layer.removeAllAnimations()
            cell.transform = indication.transform
            cell.alpha = indication.alpha
            return
        }
        UIView.animate(
            withDuration: Animation.pressRestoreDuration,
            delay: 0,
            options: [.beginFromCurrentState, .allowUserInteraction, .curveEaseOut]
        ) {
            cell.transform = indication.transform
            cell.alpha = indication.alpha
        }
    }

    func gestureRecognizer(
        _: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
    ) -> Bool {
        // The press indication runs alongside the menu's own long press.
        other === pressIndication || other === longPress
    }
}
