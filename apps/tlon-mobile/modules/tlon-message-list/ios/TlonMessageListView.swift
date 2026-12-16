import ExpoModulesCore
import UIKit

/// A conversation list drawn natively. It keeps the reader's place itself:
/// every change to the rows, the insets or the keyboard is applied together
/// with the scroll offset that holds the same message at the same spot on
/// screen, in one pass on the main thread, so nothing on screen moves unless
/// the reader moves it.
final class TlonMessageListView: ExpoView, UICollectionViewDataSource, UICollectionViewDelegate {
    let onStartReached = EventDispatcher()
    let onEndReached = EventDispatcher()
    let onVisibleRowsChange = EventDispatcher()
    let onPressRow = EventDispatcher()
    let onPressCard = EventDispatcher()
    let onPressControl = EventDispatcher()
    let onLongPressRow = EventDispatcher()
    let onMenuSelect = EventDispatcher()
    let onScrubVoiceMemo = EventDispatcher()
    /// The message menu a held row opens.
    let menu = MessageListMenu()
    /// The React view drawn after the last row (PostList's
    /// listBottomComponent, such as a bot's thinking indicator).
    private let footerSlot = HostedSlot()
    private var footerHeight: CGFloat { footerSlot.height }
    /// The React content before rows' messages, by row key.
    private var beforeSlots: [String: HostedSlot] = [:]
    /// React blocks drawn inside rows (a bot's browser card), by block key.
    private var blockSlots: [String: HostedSlot] = [:]
    let onLayoutReport = EventDispatcher()

    var theme = MessageListTheme() {
        didSet { themeChanged = true }
    }

    var topInset: CGFloat = 0
    var bottomInset: CGFloat = 0
    var fontScale: CGFloat = 1
    /// Rows that just arrived, faded in when they first appear, as
    /// PostArrival fades a row that mounts before the posts change again.
    var arrivals: [String: (delay: TimeInterval, duration: TimeInterval)] = [:]
    var initialAnchor: MessageListAnchor?
    /// Whether the last row is the conversation's newest. While it is not, a
    /// page landing below the last row is more to read, not a message to
    /// follow.
    var followsEnd = true
    /// The voice memo being played, drawn with its progress.
    var voiceMemo: VoiceMemoPlayback?
    /// `followsEnd` as it was for the rows now shown: the last page of newer
    /// rows turns it on, and must not itself be followed.
    private var shownFollowsEnd = true
    /// When each highlighted row's highlight began, by key.
    private var highlightStarts: [String: CFTimeInterval] = [:]

    private let layout = MessageListLayout()
    private let collectionView: MessageCollectionView
    private let measurer = MessageRowMeasurer()
    fileprivate let scrub = UIPanGestureRecognizer()
    private let keyboardTouch = UILongPressGestureRecognizer()
    private let simultaneousDelegate = SimultaneousGestureDelegate()
    /// A row's own tap is handled (the chat opens the message), so it keeps
    /// the keyboard up, as a pressable message does in develop.
    var rowTapsHandled = false
    fileprivate let scrubDelegate = ScrubGestureDelegate()
    /// The waveform being scrubbed: its row, frame and "row:seek:" id.
    fileprivate var scrubbing: (key: String, frame: CGRect, id: String)?
    /// A jump to newest messages not loaded yet: the newest row when it began,
    /// how far the rows travel, and whether they have left and the newest
    /// have arrived.
    private var jump: Jump?
    /// A send in progress: the rows stay where they are on screen while the
    /// composer gives back its lines, even past the end, and rise once when
    /// the message lands, as develop's useComposerSendTransition holds them.
    private var sendHold = false
    /// Space kept below the rows while a send holds them: what the composer
    /// gave back, so the held place stays one the list can scroll to, as
    /// develop pins its content's height.
    private var sendPad: CGFloat = 0
    /// The newest row when the send began. The composer can end the send in
    /// the commit that adds its message, before this list has applied those
    /// rows, so the hold lasts until a newer row lands (or a second passes).
    private var sendStartKey: String?
    private var releaseOnArrival = false
    private struct Jump {
        let newestKey: String?
        let distance: CGFloat
        let reduceMotion: Bool
        var left = false
        var arrived = false
        let id = UUID()
    }
    private let avatars = MessageAvatarStore()
    private let images = MessageImageStore()
    private var pendingStyle: MessageListStyle?

    private var rows: [MessageRow] = []
    private var indexByKey: [String: Int] = [:]
    private var layouts: [MessageRowLayout] = []
    private var pendingRows: [MessageRow]?
    /// Rows that came with a page of new ones, shown once those are measured
    /// off the main thread.
    private var rowsBeingMeasured: [MessageRow]?
    private var isMeasuringAhead = false
    private static let measureQueue = DispatchQueue(label: "io.tlon.message-list.measure", qos: .userInitiated)
    /// Fewer new rows than this are measured in the update itself, so a
    /// message that arrives shows in the same frame.
    private static let rowsToMeasureAhead = 4
    private var decodeMs: Double = 0
    private var themeChanged = false
    private var themeGeneration = 0
    private var measuredWidth: CGFloat = -1
    private var hasPlaced = false
    /// The anchor the list last opened on, and whether the reader has not yet
    /// moved it since. Until they do, a resize puts that post back in place.
    private var placedAnchor: MessageListAnchor?
    private var isOpening = false
    /// How far the keyboard lifts the content: as far as the composer rises.
    private var keyboardLift: CGFloat = 0
    /// What the composer keeps below itself once the keyboard is up (its
    /// sticky view's opened offset); the window's safe area when not given.
    var keyboardOpenedOffset: CGFloat?
    private var lastVisible: [String: Any]?
    private var isUpdating = false
    private var startReachedRowCount = -1
    private var endReachedRowCount = -1

    private enum Anchor {
        /// The end, and how far the list is pulled past it.
        case end(stretch: CGFloat)
        /// Rows on screen with their distance from the top of the scroll view,
        /// before rounding. The first that survives a change is held in
        /// place. `stretch` is how far the list is pulled past either edge,
        /// kept so a rubber band in progress carries on rather than snapping
        /// back.
        case rows([(key: String, top: CGFloat)], stretch: (top: CGFloat, bottom: CGFloat))
    }

    /// Eases the list to a target read every frame: the end as rows arrive,
    /// and the scrolls JS asks for.
    private lazy var spring: ScrollSpring = {
        let spring = ScrollSpring(scrollView: collectionView)
        spring.onStop = { [weak self] in
            self?.isFollowingEnd = false
            self?.dropSendPad()
        }
        return spring
    }()
    /// The next change holds the end even though the list is not there yet:
    /// the keyboard took over an ease to the end.
    private var holdEndOnce = false
    private var isFollowingEnd = false
    /// The end the list was at when a change came in while the reader was
    /// scrolling. The list was held where it was rather than pulled from
    /// under them; once they let go there, it goes on to the new end.
    private var endHeldDuringScroll: CGFloat?
    /// Where momentum will bring the list to rest, while it is moving.
    private var projectedOffsetY: CGFloat?

    private var isUserScrolling: Bool {
        collectionView.isTracking || collectionView.isDecelerating
    }

    required init(appContext: AppContext? = nil) {
        collectionView = MessageCollectionView(frame: .zero, collectionViewLayout: layout)
        super.init(appContext: appContext)
        collectionView.contentInsetAdjustmentBehavior = .never
        collectionView.alwaysBounceVertical = true
        collectionView.keyboardDismissMode = .interactive
        collectionView.dataSource = self
        collectionView.delegate = self
        // Taps go to a card's control when they land on one, else to the row.
        collectionView.allowsSelection = false
        collectionView.addSubview(footerSlot.container)
        let tap = UITapGestureRecognizer(target: self, action: #selector(handleTap(_:)))
        collectionView.addGestureRecognizer(tap)
        // Dragging along a voice memo's waveform scrubs it; the list scrolls
        // only once that has not begun.
        scrub.addTarget(self, action: #selector(handleScrub(_:)))
        scrub.delegate = scrubDelegate
        scrubDelegate.shouldBegin = { [weak self] recognizer in
            guard let self else { return false }
            scrubbing = scrubTarget(for: recognizer)
            return scrubbing != nil
        }
        collectionView.addGestureRecognizer(scrub)
        collectionView.panGestureRecognizer.require(toFail: scrub)
        // As develop's list (keyboardShouldPersistTaps "handled"): a touch on
        // the list that nothing handles, and that lifts without scrolling,
        // puts the keyboard away.
        keyboardTouch.minimumPressDuration = 0
        keyboardTouch.allowableMovement = 20
        keyboardTouch.cancelsTouchesInView = false
        keyboardTouch.delaysTouchesEnded = false
        keyboardTouch.delegate = simultaneousDelegate
        keyboardTouch.addTarget(self, action: #selector(handleKeyboardTouch(_:)))
        collectionView.addGestureRecognizer(keyboardTouch)
        menu.install(on: collectionView, tap: tap)
        menu.rowAt = { [weak self] point in
            guard let self, !isOnBeforeContent(point), let indexPath = collectionView.indexPathForItem(at: point), indexPath.item < rows.count,
                  rows[indexPath.item].noMenu != true,
                  let cell = collectionView.cellForItem(at: indexPath) as? MessageListCell
            else { return nil }
            return (rows[indexPath.item].key, cell)
        }
        menu.request = { [weak self] key, kind in
            self?.onLongPressRow(["key": key, "kind": kind])
        }
        menu.onSelect = { [weak self] key, selection in
            var payload: [String: String] = selection
            payload["key"] = key
            self?.onMenuSelect(payload)
        }
        collectionView.register(MessageListCell.self, forCellWithReuseIdentifier: MessageListCell.reuseIdentifier)
        measurer.images = images
        images.onFail = { [weak self] src in
            // Its rows are laid out again around the fallback, keeping the
            // reader's place.
            guard let self else { return }
            measurer.imageFailed(src)
            update(reason: "images") {}
        }
        images.onLoad = { [weak self] src, sizeWasUnknown in
            guard let self else { return }
            if sizeWasUnknown {
                // Rows that guessed its size are laid out again, keeping the
                // reader's place.
                measurer.imageSizeArrived(src)
                update(reason: "images") {}
            } else {
                collectionView.visibleCells.forEach { ($0 as? MessageListCell)?.showImages() }
            }
        }
        avatars.onChange = { [weak self] in
            self?.collectionView.visibleCells.forEach { ($0 as? MessageListCell)?.redrawAvatars() }
        }
        MessageListProbe.views.add(self)
        // Hidden until it has been placed where it opens.
        collectionView.alpha = 0
        addSubview(collectionView)
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(keyboardWillChangeFrame(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification,
            object: nil
        )
    }

    // MARK: - Props

    func setRowsJson(_ json: String) {
        let start = CACurrentMediaTime()
        defer { decodeMs = (CACurrentMediaTime() - start) * 1000 }
        do {
            pendingRows = try JSONDecoder().decode([MessageRow].self, from: Data(json.utf8))
        } catch {
            log.error("TlonMessageList: could not decode rows: \(error)")
        }
    }

    func setAvatarsJson(_ json: String) {
        avatars.setJson(json)
        collectionView.visibleCells.forEach { ($0 as? MessageListCell)?.redrawAvatars() }
    }

    func setStyleJson(_ json: String) {
        do {
            pendingStyle = try JSONDecoder().decode(MessageListStyle.self, from: Data(json.utf8))
        } catch {
            log.error("TlonMessageList: could not decode style: \(error)")
        }
    }

    func commitProps() {
        let otherChanges = pendingStyle != nil || fontScale != RNFont.fontScale || themeChanged
            || (hasPlaced && initialAnchor != placedAnchor) || voiceMemo != measurer.voiceMemo
        if let pendingRows, !otherChanges, measureAhead(pendingRows) {
            self.pendingRows = nil
            return
        }
        let waitingRows = takeRowsBeingMeasured()
        let newRows = pendingRows ?? waitingRows
        pendingRows = nil
        let voiceMemoChanged = voiceMemo != measurer.voiceMemo
        update(reason: newRows != nil ? "rows" : voiceMemoChanged ? "images" : "props") {
            if let pendingStyle {
                self.pendingStyle = nil
                measurer.style = pendingStyle
                themeGeneration += 1
                measuredWidth = -1
            }
            if fontScale != RNFont.fontScale {
                RNFont.fontScale = fontScale
                measurer.style = measurer.style
                themeGeneration += 1
                measuredWidth = -1
            }
            if themeChanged {
                themeChanged = false
                themeGeneration += 1
                measurer.theme = theme
                avatars.placeholderColor = theme.secondaryBackground
                collectionView.backgroundColor = theme.background
                backgroundColor = theme.background
                measuredWidth = -1
            }
            measurer.setVoiceMemo(voiceMemo)
            if let newRows {
                takeRows(newRows)
            }
            // Without an anchor any more (the reader asked for the newest
            // messages), the list opens again at its end.
            if hasPlaced, initialAnchor != placedAnchor {
                resetPlacement()
            }
        }
        shownFollowsEnd = followsEnd
    }

    private func takeRows(_ newRows: [MessageRow]) {
        // A set of rows with nothing in common with the last is another
        // conversation: open it afresh rather than hold the old place.
        let isNewConversation = !rows.isEmpty && !newRows.isEmpty
            && !newRows.contains { indexByKey[$0.key] != nil }
        rows = newRows
        if isNewConversation {
            resetPlacement()
        }
    }

    /// Measures a page of new rows on a background queue, then shows them,
    /// so a page landing mid-scroll costs the main thread only the update.
    /// False when the rows should be measured and shown now instead.
    private func measureAhead(_ newRows: [MessageRow]) -> Bool {
        if isMeasuringAhead {
            rowsBeingMeasured = newRows
            return true
        }
        let width = bounds.width
        guard hasPlaced, width > 0, width == measuredWidth else { return false }
        let unmeasured = measurer.unmeasured(newRows, width: width)
        guard unmeasured.count >= Self.rowsToMeasureAhead else { return false }
        rowsBeingMeasured = newRows
        isMeasuringAhead = true
        let copy = measurer.copy()
        Self.measureQueue.async { [weak self] in
            for row in unmeasured {
                _ = copy.layout(for: row, width: width)
            }
            DispatchQueue.main.async {
                self?.finishMeasuringAhead(copy)
            }
        }
        return true
    }

    private func finishMeasuringAhead(_ copy: MessageRowMeasurer) {
        isMeasuringAhead = false
        let adopted = measurer.adopt(copy)
        guard let newRows = takeRowsBeingMeasured() else { return }
        // Another page that came while these were measured goes the same way;
        // after a change that threw the measured rows away, they are measured
        // now, so rows can't wait on a stream of image loads.
        if adopted, measureAhead(newRows) { return }
        showRows(newRows)
    }

    private func showRows(_ newRows: [MessageRow]) {
        update(reason: "rows") { takeRows(newRows) }
        shownFollowsEnd = followsEnd
    }

    private func takeRowsBeingMeasured() -> [MessageRow]? {
        defer { rowsBeingMeasured = nil }
        return rowsBeingMeasured
    }

    /// Shows rows still being measured, before a command that may be about
    /// them.
    private func showRowsBeingMeasured() {
        guard let newRows = takeRowsBeingMeasured() else { return }
        showRows(newRows)
    }

    private func resetPlacement() {
        stopSpring()
        endHeldDuringScroll = nil
        hasPlaced = false
        isOpening = false
        collectionView.alpha = 0
        startReachedRowCount = -1
        endReachedRowCount = -1
        lastVisible = nil
    }

    // MARK: - Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        guard collectionView.frame != bounds else { return }
        update(reason: "resize") {
            collectionView.frame = bounds
        }
    }

    override func safeAreaInsetsDidChange() {
        super.safeAreaInsetsDidChange()
        update(reason: "safeArea") {}
    }

    /// Applies a change and puts back the reader's place in the same pass.
    /// Never animated: UIKit calls some of its notifications (the keyboard's
    /// among them) inside its own animation, and cells laid out there would
    /// slide and fade in over other rows.
    private func update(reason: String, _ change: () -> Void) {
        UIView.performWithoutAnimation {
            applyUpdate(reason: reason, change)
        }
    }

    private func applyUpdate(reason: String, _ change: () -> Void) {
        let start = CACurrentMediaTime()
        let drawnBefore = MessageListCell.drawnRows
        let wasDecelerating = collectionView.isDecelerating
        let rowsChange = reason == "rows" || reason == "images" || reason == "slots"
        let anchor = hasPlaced ? captureAnchor(rowsChange: rowsChange) : nil
        let newestBefore = rows.last?.key
        let offsetBefore = collectionView.contentOffset.y
        isUpdating = true
        defer { isUpdating = false }
        change()
        guard bounds.width > 0 else { return }

        let width = bounds.width
        var timings: [String: Double] = [:]
        measurer.windowSize = window?.bounds.size ?? UIScreen.main.bounds.size
        if width != measuredWidth || layouts.count != rows.count || rowsChange {
            let restyled = width != measuredWidth
            measuredWidth = width
            var mark = CACurrentMediaTime()
            indexByKey = Dictionary(uniqueKeysWithValues: rows.enumerated().map { ($1.key, $0) })
            let missesBefore = measurer.misses
            let measured = rows.map { measurer.layout(for: $0, width: width) }
            measurer.retainOnly(Set(indexByKey.keys))
            timings["measureMs"] = (CACurrentMediaTime() - mark) * 1000
            timings["measured"] = Double(measurer.misses - missesBefore)
            mark = CACurrentMediaTime()
            if restyled || !applyChanges(measured, anchor: anchor) {
                layouts = measured
                shownKeys = rows.map(\.key)
                layout.setHeights(layouts.map(\.height))
                collectionView.reloadData()
            }
            timings["reloadMs"] = (CACurrentMediaTime() - mark) * 1000
        }
        let layoutStart = CACurrentMediaTime()
        applyInsets()
        layout.invalidateLayout()
        collectionView.layoutIfNeeded()
        positionSlots()
        timings["layoutMs"] = (CACurrentMediaTime() - layoutStart) * 1000

        var shift: CGFloat?
        var anchorKey: String?
        if hasPlaced, isOpening, reason != "rows",
           let placedAnchor, let index = indexByKey[placedAnchor.key]
        {
            setOffsetY(offset(toShow: index, centered: placedAnchor.centered))
            (anchorKey, shift) = (placedAnchor.key, 0)
        } else if hasPlaced, case .end? = anchor, reason == "rows", let newestBefore,
                  rows.last?.key != newestBefore, indexByKey[newestBefore] != nil,
                  !UIAccessibility.isReduceMotionEnabled
        {
            // A row arrived at the end: hold the rows where they are and ease
            // on to the new end, as develop's ConversationViewport follows it.
            // A sent message eases from wherever the send held the rows.
            setOffsetY(sendHold ? offsetBefore : clamp(offsetBefore))
            followEnd()
            (anchorKey, shift) = (newestBefore, 0)
        } else if hasPlaced {
            (anchorKey, shift) = restore(anchor)
        } else {
            placeInitially()
        }
        // Lay out again at the offset just set. Left to the next layout pass,
        // which an update during a commit does not get until the frame after,
        // the screen would show the rows from before the offset moved.
        collectionView.layoutIfNeeded()
        positionSlots()
        timings["decodeMs"] = reason == "rows" ? decodeMs : 0
        timings["deceleratingBefore"] = wasDecelerating ? 1 : 0
        timings["deceleratingAfter"] = collectionView.isDecelerating ? 1 : 0
        if releaseOnArrival, rows.last?.key != sendStartKey {
            releaseOnArrival = false
            releaseSendHold()
        }
        report(reason: reason, anchorKey: anchorKey, shift: shift, start: start, extra: timings)
        MessageListProbe.note(String(
            format: "%@ %.1fms drew=%d shift=%@ anchor=%@",
            reason,
            (CACurrentMediaTime() - start) * 1000,
            MessageListCell.drawnRows - drawnBefore,
            shift.map { String(format: "%.1f", $0) } ?? "-",
            anchorKey ?? (hasPlaced ? "end" : "-")
        ))
        isUpdating = false
        noteJumpArrival()
        scrollStateChanged()
    }

    /// The keys of the rows the collection view shows, in order.
    private var shownKeys: [String] = []

    /// Tells the collection view which rows came, went or changed, so rows
    /// that stay keep their cells and their drawing; reloading every cell
    /// would redraw the whole screen for each page or message that lands.
    /// False when the change has to be a reload instead.
    private func applyChanges(_ measured: [MessageRowLayout], anchor: Anchor?) -> Bool {
        let keys = rows.map(\.key)
        guard hasPlaced, collectionView.numberOfItems(inSection: 0) == shownKeys.count else { return false }
        let difference = keys.difference(from: shownKeys)
        var removed: [IndexPath] = []
        var inserted: [IndexPath] = []
        for change in difference {
            switch change {
            case let .remove(offset, _, _): removed.append(IndexPath(item: offset, section: 0))
            case let .insert(offset, _, _): inserted.append(IndexPath(item: offset, section: 0))
            }
        }
        var previous: [String: ObjectIdentifier] = [:]
        for (key, row) in zip(shownKeys, layouts) {
            previous[key] = ObjectIdentifier(row.root)
        }
        var changed: [IndexPath] = []
        for (index, key) in keys.enumerated() {
            if let before = previous[key], before != ObjectIdentifier(measured[index].root) {
                changed.append(IndexPath(item: index, section: 0))
            }
        }
        UIView.performWithoutAnimation {
            collectionView.performBatchUpdates {
                layouts = measured
                shownKeys = keys
                layout.setHeights(measured.map(\.height))
                // Rows held on screen stay where they were through the
                // update, so the collection view keeps their cells.
                if case let .rows(candidates, _)? = anchor, !isOpening {
                    _ = holdRows(candidates)
                }
                collectionView.deleteItems(at: removed)
                collectionView.insertItems(at: inserted)
            }
            if !changed.isEmpty {
                collectionView.reconfigureItems(at: changed)
            }
        }
        return true
    }

    private func applyInsets() {
        let viewport = UIEdgeInsets(
            top: topInset,
            left: 0,
            bottom: footerHeight + bottomInset + safeAreaInsets.bottom + keyboardLift + sendPad,
            right: 0
        )
        layout.viewportInsets = viewport
        // The top inset also hides the content above the rows' origin.
        let insets = UIEdgeInsets(top: viewport.top - layout.contentTop, left: 0, bottom: viewport.bottom, right: 0)
        if collectionView.contentInset != insets {
            collectionView.contentInset = insets
        }
        if collectionView.verticalScrollIndicatorInsets != viewport {
            collectionView.verticalScrollIndicatorInsets = viewport
        }
    }

    /// Moves the rows' origin so the first held row that is still there sits
    /// where it was on screen, leaving the scroll offset alone.
    private func holdRows(_ candidates: [(key: String, top: CGFloat)]) -> String? {
        for candidate in candidates {
            guard let index = indexByKey[candidate.key], index < layout.heights.count else { continue }
            let delta = collectionView.contentOffset.y + candidate.top - layout.unroundedTop(at: index)
            if delta != 0 {
                layout.origin += delta
                rebaseOriginIfNeeded()
                applyInsets()
                layout.invalidateLayout()
            }
            return candidate.key
        }
        return nil
    }

    /// Keeps the origin far from the content's top edge. Thousands of
    /// messages of history above can use up the space; moving back costs one
    /// offset change.
    private func rebaseOriginIfNeeded() {
        let base = MessageListLayout.baseOrigin
        guard layout.origin < base / 20 || layout.origin > base * 2 else { return }
        let shift = (base - layout.origin).rounded()
        layout.origin += shift
        applyInsets()
        layout.invalidateLayout()
        collectionView.contentOffset.y += shift
    }

    private var minOffsetY: CGFloat {
        -collectionView.adjustedContentInset.top
    }

    private var maxOffsetY: CGFloat {
        let insets = collectionView.adjustedContentInset
        return max(minOffsetY, layout.collectionViewContentSize.height + insets.bottom - collectionView.bounds.height)
    }

    private var isAtEnd: Bool {
        collectionView.contentOffset.y >= maxOffsetY - 2
    }

    private func clamp(_ y: CGFloat) -> CGFloat {
        min(max(y, minOffsetY), maxOffsetY)
    }

    private func clamp(_ y: CGFloat, stretch: (top: CGFloat, bottom: CGFloat)) -> CGFloat {
        min(max(y, minOffsetY - stretch.top), maxOffsetY + stretch.bottom)
    }

    private func followEnd() {
        isOpening = false
        endHeldDuringScroll = nil
        isFollowingEnd = true
        // The end without a send's padding: where the rows settle.
        spring.run { [weak self] in self.map { $0.maxOffsetY - $0.sendPad } }
    }

    /// Lets go of a send's padding once the list no longer needs it to stay
    /// where it is: at or above its end without it.
    private func dropSendPad() {
        guard sendPad > 0, !spring.isRunning,
              collectionView.contentOffset.y <= maxOffsetY - sendPad + 0.5
        else { return }
        sendPad = 0
        applyInsets()
    }

    private func stopSpring() {
        spring.stop()
        isFollowingEnd = false
    }

    private func setOffsetY(_ y: CGFloat) {
        let current = collectionView.contentOffset
        if current.y != y {
            collectionView.contentOffset = CGPoint(x: current.x, y: y)
        }
    }

    /// What to hold still through a change. At the end that is the end, except
    /// that rows changing at the end of older history leave the rows in view
    /// where they are.
    private func captureAnchor(rowsChange: Bool) -> Anchor? {
        guard !rows.isEmpty, layout.heights.count == rows.count else { return nil }
        let offsetY = collectionView.contentOffset.y
        let stretch = (top: max(0, minOffsetY - offsetY), bottom: max(0, offsetY - maxOffsetY))
        if holdEndOnce {
            holdEndOnce = false
            return .end(stretch: 0)
        }
        // The list growing as the composer shrinks moves nothing on screen.
        if sendHold, !rowsChange, let held = rowsAnchor(offsetY: offsetY, stretch: stretch) {
            return held
        }
        if isAtEnd || isFollowingEnd {
            if isUserScrolling {
                // Never move what is under a finger or carried by momentum.
                if shownFollowsEnd {
                    endHeldDuringScroll = maxOffsetY
                }
            } else if !spring.isRunning, shownFollowsEnd || !rowsChange {
                return .end(stretch: stretch.bottom)
            }
        }
        return rowsAnchor(offsetY: offsetY, stretch: stretch) ?? .end(stretch: stretch.bottom)
    }

    /// The rows at the top of the screen and where they are.
    private func rowsAnchor(offsetY: CGFloat, stretch: (top: CGFloat, bottom: CGFloat)) -> Anchor? {
        let visibleTop = offsetY + layout.viewportInsets.top
        guard let first = layout.firstIndex(below: visibleTop) else { return nil }
        let last = min(rows.count, first + 12)
        return .rows((first ..< last).map { index in
            (key: rows[index].key, top: layout.unroundedTop(at: index) - offsetY)
        }, stretch: stretch)
    }

    /// Begins or ends a send's hold. Ending it eases to the end, as develop
    /// scrolls to the end once the send is over.
    func holdForSend(_ hold: Bool) {
        guard hold != sendHold else { return }
        if hold {
            sendHold = true
            sendStartKey = rows.last?.key
            releaseOnArrival = false
            return
        }
        guard rows.last?.key == sendStartKey else {
            releaseSendHold()
            return
        }
        releaseOnArrival = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            guard let self, self.releaseOnArrival else { return }
            self.releaseOnArrival = false
            self.releaseSendHold()
        }
    }

    private func releaseSendHold() {
        sendHold = false
        guard hasPlaced, !isUserScrolling else {
            dropSendPad()
            return
        }
        if UIAccessibility.isReduceMotionEnabled {
            setOffsetY(maxOffsetY - sendPad)
            dropSendPad()
        } else {
            followEnd()
        }
    }

    private func restore(_ anchor: Anchor?) -> (String?, CGFloat?) {
        switch anchor {
        case .none:
            return (nil, nil)
        case let .end(stretch):
            setOffsetY(maxOffsetY + stretch)
            return (nil, 0)
        case let .rows(candidates, stretch):
            let key = holdRows(candidates)
            let held = collectionView.contentOffset.y
            // Under a finger the rows stay put even past an edge; the list
            // bounces back when it is let go, as it would from any stretch.
            // During a send they stay put past the end until its message
            // lands, with room kept below them.
            if sendHold, held > maxOffsetY {
                sendPad += held - maxOffsetY
                applyInsets()
            }
            let offset = collectionView.isTracking || sendHold ? held : clamp(held, stretch: stretch)
            setOffsetY(offset)
            return (key, key == nil ? nil : held - offset)
        }
    }

    private func placeInitially() {
        guard !rows.isEmpty else { return }
        let target: CGFloat
        if let initialAnchor {
            // Wait for the rows that contain the post the chat opens on.
            guard let index = indexByKey[initialAnchor.key] else { return }
            target = offset(toShow: index, centered: initialAnchor.centered)
        } else {
            target = maxOffsetY
        }
        setOffsetY(target)
        hasPlaced = true
        placedAnchor = initialAnchor
        isOpening = true
        collectionView.alpha = jump == nil ? 1 : 0
    }

    /// The space between the header and the composer or keyboard. The footer
    /// scrolls through it with the rows, though its height is in the inset.
    private var visibleHeight: CGFloat {
        let insets = layout.viewportInsets
        return collectionView.bounds.height - insets.top - (insets.bottom - footerHeight)
    }

    private func offset(toShow index: Int, centered: Bool) -> CGFloat {
        let frame = layout.frame(at: index)
        let insets = layout.viewportInsets
        let y = centered
            ? frame.midY - insets.top - visibleHeight / 2
            : frame.minY - insets.top
        return clamp(y)
    }

    // MARK: - Hosted React content

    // React content arrives as this view's children, told apart by testID:
    // the footer, drawn after the last row in the space the bottom inset keeps
    // for it, and the content before some rows' messages, in the space those
    // rows keep. Both scroll with the rows.
    override func mountChildComponentView(_ childComponentView: UIView, index _: Int) {
        let id = childComponentView.accessibilityIdentifier ?? ""
        let slot: HostedSlot
        if id.hasPrefix(Self.blockPrefix) {
            slot = HostedSlot()
            blockSlots[String(id.dropFirst(Self.blockPrefix.count))] = slot
            slot.container.layer.zPosition = 1
            collectionView.addSubview(slot.container)
            collectionView.hostedContainers.append(slot.container)
        } else if id.hasPrefix(Self.beforePrefix) {
            slot = HostedSlot()
            beforeSlots[String(id.dropFirst(Self.beforePrefix.count))] = slot
            // Over the rows, whose cells are opaque.
            slot.container.layer.zPosition = 1
            collectionView.addSubview(slot.container)
            collectionView.hostedContainers.append(slot.container)
        } else {
            slot = footerSlot
        }
        slot.mount(childComponentView) { [weak self] in
            self?.slotSizeChanged()
        }
        slotSizeChanged()
    }

    override func unmountChildComponentView(_ childComponentView: UIView, index _: Int) {
        footerSlot.unmount(childComponentView)
        for (key, slot) in beforeSlots where slot.view === childComponentView {
            slot.unmount(childComponentView)
            slot.container.removeFromSuperview()
            collectionView.hostedContainers.removeAll { $0 === slot.container }
            beforeSlots[key] = nil
        }
        for (key, slot) in blockSlots where slot.view === childComponentView {
            slot.unmount(childComponentView)
            slot.container.removeFromSuperview()
            collectionView.hostedContainers.removeAll { $0 === slot.container }
            blockSlots[key] = nil
        }
        childComponentView.removeFromSuperview()
        slotSizeChanged()
    }

    private static let beforePrefix = "NativeMessageListBefore:"
    private static let blockPrefix = "NativeMessageListBlock:"

    private func slotSizeChanged() {
        var changed = false
        let footer = footerSlot.view?.bounds.height ?? 0
        if footer != footerHeight {
            changed = true
        }
        for (key, slot) in beforeSlots {
            if measurer.setBeforeHeight(slot.view?.bounds.height ?? 0, for: key) {
                changed = true
            }
        }
        for (key, slot) in blockSlots {
            if measurer.setHostedHeight(slot.view?.bounds.height ?? 0, for: key) {
                changed = true
            }
        }
        guard changed else {
            positionSlots()
            return
        }
        update(reason: "slots") {
            footerSlot.height = footer
        }
    }

    private func positionSlots() {
        let width = collectionView.bounds.width
        footerSlot.container.frame = CGRect(
            x: 0,
            y: layout.collectionViewContentSize.height,
            width: width,
            height: footerHeight
        )
        for (key, slot) in beforeSlots {
            guard let index = indexByKey[key], index < layouts.count, let y = layouts[index].beforeY else {
                slot.container.isHidden = true
                continue
            }
            let height = slot.view?.bounds.height ?? 0
            slot.container.isHidden = false
            slot.container.frame = CGRect(x: 0, y: layout.frame(at: index).minY + y, width: width, height: height)
        }
        // Block keys are "<row key><US><index>".
        for (key, slot) in blockSlots {
            let rowKey = String(key.prefix { $0 != "\u{1f}" })
            guard let index = indexByKey[rowKey], index < layouts.count, let y = layouts[index].hostedY[key] else {
                slot.container.isHidden = true
                continue
            }
            slot.container.isHidden = false
            slot.container.frame = CGRect(
                x: 0,
                y: layout.frame(at: index).minY + y,
                width: width,
                height: slot.view?.bounds.height ?? 0
            )
        }
    }

    /// Whether a point in the collection view is on hosted React content,
    /// which handles its own touches.
    func isOnHostedContent(_ point: CGPoint) -> Bool {
        isOnBeforeContent(point)
            || blockSlots.values.contains { !$0.container.isHidden && $0.container.frame.contains(point) }
    }

    /// Whether a point is on React content between rows (activity lines),
    /// which is not part of a message: holding it opens no message's menu.
    func isOnBeforeContent(_ point: CGPoint) -> Bool {
        beforeSlots.values.contains { !$0.container.isHidden && $0.container.frame.contains(point) }
    }

    // MARK: - Keyboard

    /// Where the keyboard is taking the list, and the animation that times it.
    private var keyboardTarget: CGFloat = 0
    private var keyboardStart: CGFloat = 0
    private let keyboardClock = UIView()
    private var keyboardLink: CADisplayLink?
    private var keyboardClockStarted = false

    /// How far a keyboard at `endFrame` (in screen coordinates) lifts the
    /// content. The composer rides the keyboard, less what it keeps below
    /// itself, so the newest row stays above it whether or not this list
    /// reaches the bottom of the screen under the composer.
    private func keyboardLift(forKeyboardAt endFrame: CGRect, in window: UIWindow) -> CGFloat {
        let keyboardInWindow = window.convert(endFrame, from: window.screen.coordinateSpace)
        let keyboardHeight = max(0, window.bounds.maxY - keyboardInWindow.minY)
        return max(0, keyboardHeight - (keyboardOpenedOffset ?? window.safeAreaInsets.bottom))
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        // A list made while the keyboard is already up heard none of its
        // notifications: start from where it is.
        guard let window, let endFrame = KeyboardFrame.end else { return }
        let lift = keyboardLift(forKeyboardAt: endFrame, in: window)
        guard lift != keyboardTarget else { return }
        keyboardTarget = lift
        update(reason: "keyboard") { keyboardLift = lift }
    }

    @objc private func keyboardWillChangeFrame(_ notification: Notification) {
        guard let window,
              let info = notification.userInfo,
              let endFrame = (info[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
        else { return }
        let lift = keyboardLift(forKeyboardAt: endFrame, in: window)
        guard lift != keyboardTarget else { return }
        if isFollowingEnd {
            // The keyboard takes the list on to the end instead.
            stopSpring()
            holdEndOnce = true
        }
        keyboardStart = keyboardLift
        keyboardTarget = lift
        let duration = info[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        let curve = info[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt ?? 7
        guard duration > 0 else {
            stopFollowingKeyboard()
            update(reason: "keyboard") { keyboardLift = lift }
            return
        }
        // The list is laid out frame by frame along the keyboard's own curve,
        // read off a view animated with it. Animating the scroll view's bounds
        // in one go instead slides rows that come on screen in from wherever
        // their cells were last used.
        if keyboardClock.superview == nil {
            keyboardClock.isUserInteractionEnabled = false
            addSubview(keyboardClock)
        }
        UIView.performWithoutAnimation {
            keyboardClock.layer.removeAllAnimations()
            keyboardClock.frame = .zero
        }
        keyboardClockStarted = false
        UIView.animate(
            withDuration: duration,
            delay: 0,
            options: [UIView.AnimationOptions(rawValue: curve << 16)]
        ) {
            self.keyboardClock.frame = CGRect(x: 0, y: 1000, width: 0, height: 0)
        }
        // Followed from the next frame on, outside the keyboard's animation.
        if keyboardLink == nil {
            let link = CADisplayLink(target: KeyboardStep(self), selector: #selector(KeyboardStep.step(_:)))
            link.add(to: .main, forMode: .common)
            keyboardLink = link
        }
    }

    fileprivate func followKeyboard() {
        let done = keyboardClock.layer.animationKeys()?.isEmpty ?? true
        // Until the animation is committed its presentation shows where it
        // ends, as it does once it has finished.
        let shown = keyboardClock.layer.presentation()?.frame.minY ?? 0
        if shown < keyboardClock.frame.minY {
            keyboardClockStarted = true
        }
        let progress = keyboardClockStarted ? min(shown / 1000, 1) : 0
        let lift = done ? keyboardTarget : keyboardStart + (keyboardTarget - keyboardStart) * min(max(progress, 0), 1)
        if lift != keyboardLift {
            update(reason: "keyboard") { keyboardLift = lift }
        }
        if done {
            stopFollowingKeyboard()
        }
    }

    private func stopFollowingKeyboard() {
        keyboardLink?.invalidate()
        keyboardLink = nil
    }

    // MARK: - Commands

    private var benchmark: MessageListBenchmark?

    func runScrollBenchmark(
        speed: CGFloat,
        duration: CFTimeInterval,
        completion: @escaping ([String: Any]) -> Void
    ) {
        isOpening = false
        benchmark?.cancel()
        let benchmark = MessageListBenchmark(
            scrollView: collectionView,
            speed: speed,
            duration: duration,
            offsetRange: { [weak self] in
                guard let self else { return 0 ... 0 }
                return minOffsetY ... maxOffsetY
            },
            completion: { [weak self] result in
                self?.benchmark = nil
                completion(result)
            }
        )
        self.benchmark = benchmark
        benchmark.run()
    }

    // Animated scrolls run on the spring, which reads its target every
    // frame: rows that land or resize on the way move the target with them
    // instead of stopping the scroll short.
    func scrollToEnd(animated: Bool) {
        showRowsBeingMeasured()
        isOpening = false
        if animated, !UIAccessibility.isReduceMotionEnabled {
            followEnd()
        } else {
            stopSpring()
            endHeldDuringScroll = nil
            setOffsetY(maxOffsetY)
        }
    }

    /// Telegram-style jump to the newest messages when they are not loaded:
    /// the rows on screen slide up and fade, and once newer rows land the
    /// list shows its end, rising into place. Without newer rows within a
    /// few seconds the list fades back where it is.
    func jumpToNewest() {
        guard jump == nil, hasPlaced, let snapshot = collectionView.snapshotView(afterScreenUpdates: false) else {
            scrollToEnd(animated: true)
            return
        }
        stopSpring()
        let reduceMotion = UIAccessibility.isReduceMotionEnabled
        let distance = reduceMotion ? 0 : min(bounds.height * 0.3, 240)
        let started = Jump(newestKey: rows.last?.key, distance: distance, reduceMotion: reduceMotion)
        jump = started
        snapshot.frame = collectionView.frame
        insertSubview(snapshot, aboveSubview: collectionView)
        collectionView.alpha = 0
        UIView.animate(
            withDuration: reduceMotion ? 0.15 : 0.22,
            delay: 0,
            options: [.curveEaseIn, .beginFromCurrentState]
        ) {
            snapshot.transform = CGAffineTransform(translationX: 0, y: -distance)
            snapshot.alpha = 0
        } completion: { _ in
            snapshot.removeFromSuperview()
        }
        // The newest may rise in once the rows are well on their way out, so
        // the two overlap rather than leave a blank beat between them.
        DispatchQueue.main.asyncAfter(deadline: .now() + (reduceMotion ? 0.1 : 0.12)) { [weak self] in
            guard let self, jump?.id == started.id else { return }
            jump?.left = true
            if jump?.arrived == true { showJumpArrival() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
            guard let self, let pending = jump, pending.id == started.id, !pending.arrived else { return }
            // Nothing newer landed: show the rows where they are.
            jump = nil
            UIView.animate(withDuration: 0.2) { self.collectionView.alpha = self.hasPlaced ? 1 : 0 }
        }
    }

    /// Newer rows have landed and the list has been placed: show its end.
    private func noteJumpArrival() {
        guard var pending = jump, !pending.arrived, hasPlaced,
              let newest = rows.last?.key, newest != pending.newestKey
        else { return }
        pending.arrived = true
        jump = pending
        isOpening = false
        setOffsetY(maxOffsetY)
        collectionView.layoutIfNeeded()
        positionSlots()
        collectionView.alpha = 0
        if pending.left {
            // Outside the update, whose changes run without animation.
            DispatchQueue.main.async { [weak self] in self?.showJumpArrival() }
        }
    }

    private func showJumpArrival() {
        guard let pending = jump, pending.arrived else { return }
        jump = nil
        collectionView.transform = CGAffineTransform(translationX: 0, y: pending.distance)
        UIView.animate(withDuration: pending.reduceMotion ? 0.2 : 0.25, delay: 0, options: [.curveEaseOut]) {
            self.collectionView.alpha = 1
        }
        UIView.animate(
            withDuration: 0.5,
            delay: 0,
            usingSpringWithDamping: 0.88,
            initialSpringVelocity: 0,
            options: [.allowUserInteraction]
        ) {
            self.collectionView.transform = .identity
        }
    }

    func scrollToKey(_ key: String, centered: Bool, animated: Bool) -> Bool {
        showRowsBeingMeasured()
        guard let index = indexByKey[key] else { return false }
        isOpening = false
        endHeldDuringScroll = nil
        stopSpring()
        if animated, !UIAccessibility.isReduceMotionEnabled {
            spring.run { [weak self] in
                guard let self, let index = indexByKey[key] else { return nil }
                return offset(toShow: index, centered: centered)
            }
        } else {
            setOffsetY(offset(toShow: index, centered: centered))
        }
        return true
    }

    // MARK: - Probe

    /// What is on screen now, as the probe compares frame to frame.
    func probeSample() -> MessageListProbe.Sample {
        // What the next frame shows: the model, except while Core Animation
        // animates the list, when it is the presentation.
        let isLayerAnimating = !(collectionView.layer.animationKeys() ?? []).isEmpty
        let shown = isLayerAnimating
            ? collectionView.layer.presentation()?.bounds.minY ?? collectionView.contentOffset.y
            : collectionView.contentOffset.y
        var tops: [String: CGFloat] = [:]
        for cell in collectionView.visibleCells {
            guard let indexPath = collectionView.indexPath(for: cell), indexPath.item < rows.count else { continue }
            let frame = isLayerAnimating ? cell.layer.presentation()?.frame ?? cell.frame : cell.frame
            tops[rows[indexPath.item].key] = frame.minY - shown
        }
        var frames: [(key: String, frame: CGRect)] = []
        var animatedCells: [String] = []
        for cell in collectionView.visibleCells {
            guard let indexPath = collectionView.indexPath(for: cell), indexPath.item < rows.count else { continue }
            let key = rows[indexPath.item].key
            frames.append((key, cell.frame))
            var layers = [cell.layer, cell.contentView.layer]
            layers += cell.contentView.subviews.map(\.layer)
            let keys = layers.flatMap { $0.animationKeys() ?? [] }.filter { $0 != "highlight" }
            if !keys.isEmpty {
                animatedCells.append("\(key.suffix(6)):\(keys.joined(separator: ","))")
            }
        }
        frames.sort { $0.frame.minY < $1.frame.minY }
        var overlaps: [String] = []
        for (above, below) in zip(frames, frames.dropFirst()) where above.frame.maxY > below.frame.minY + 0.5 {
            overlaps.append("\(above.key.suffix(6))/\(below.key.suffix(6)):\(Int(above.frame.maxY - below.frame.minY))")
        }
        let offset = collectionView.contentOffset.y
        return MessageListProbe.Sample(
            rows: tops,
            offset: offset,
            inRange: offset >= minOffsetY - 0.5 && offset <= maxOffsetY + 0.5,
            tracking: collectionView.isTracking,
            decelerating: collectionView.isDecelerating,
            animating: spring.isRunning || keyboardLink != nil || isLayerAnimating,
            fingerY: collectionView.panGestureRecognizer.translation(in: collectionView).y,
            overlaps: overlaps,
            animatedCells: animatedCells
        )
    }

    // MARK: - Events

    func scrollViewWillBeginDragging(_: UIScrollView) {
        isOpening = false
        stopSpring()
        projectedOffsetY = nil
    }

    func scrollViewWillEndDragging(
        _: UIScrollView,
        withVelocity _: CGPoint,
        targetContentOffset: UnsafeMutablePointer<CGPoint>
    ) {
        // A fling asks for the next page as it starts, not once it is nearly
        // at the edge, so momentum does not stop dead at the last loaded row.
        projectedOffsetY = targetContentOffset.pointee.y
        scrollStateChanged()
    }

    func scrollViewDidEndDragging(_: UIScrollView, willDecelerate decelerate: Bool) {
        if !decelerate {
            scrollSettled()
        }
    }

    func scrollViewDidEndDecelerating(_: UIScrollView) {
        scrollSettled()
    }

    /// The reader let go. If the end moved on while they held the list at
    /// it, and they left it there, the list follows on to the new end.
    private func scrollSettled() {
        projectedOffsetY = nil
        if !sendHold {
            dropSendPad()
        }
        if let held = endHeldDuringScroll {
            endHeldDuringScroll = nil
            if collectionView.contentOffset.y >= held - 2, maxOffsetY > collectionView.contentOffset.y + 0.5 {
                followEnd()
            }
        }
        scrollStateChanged()
    }

    func scrollViewDidScroll(_: UIScrollView) {
        scrollStateChanged()
    }

    private func scrollStateChanged() {
        guard hasPlaced, !isUpdating, !rows.isEmpty else { return }
        let offsetY = collectionView.contentOffset.y
        let threshold = collectionView.bounds.height * 1.5
        let resting = projectedOffsetY ?? offsetY
        if min(offsetY, resting) - minOffsetY < threshold, startReachedRowCount != rows.count {
            startReachedRowCount = rows.count
            onStartReached([:])
        }
        if maxOffsetY - max(offsetY, resting) < threshold, endReachedRowCount != rows.count {
            endReachedRowCount = rows.count
            onEndReached([:])
        }

        let insets = layout.viewportInsets
        // Past the rows, the footer alone is on screen, below the last of them.
        let first = layout.firstIndex(below: offsetY + insets.top) ?? rows.count - 1
        let last = layout.firstIndex(below: offsetY + insets.top + visibleHeight - 0.5) ?? rows.count - 1
        let visible: [String: Any] = [
            "firstKey": rows[first].key,
            "lastKey": rows[last].key,
            // Easing to the end counts as being there.
            "isAtEnd": isAtEnd || isFollowingEnd,
            // Within a screen of the end, where develop's list counts itself
            // at the bottom and hides its scroll-to-bottom button.
            "isNearEnd": isFollowingEnd || maxOffsetY - offsetY <= visibleHeight,
        ]
        if lastVisible.map({ NSDictionary(dictionary: $0).isEqual(to: visible) }) != true {
            lastVisible = visible
            onVisibleRowsChange(visible)
        }
    }

    private func report(
        reason: String,
        anchorKey: String?,
        shift: CGFloat?,
        start: CFTimeInterval,
        extra: [String: Double]
    ) {
        var payload: [String: Any] = [
            "reason": reason,
            "rows": rows.count,
            "placed": hasPlaced,
            "atEnd": isAtEnd,
            "contentHeight": layout.collectionViewContentSize.height,
            "ms": (CACurrentMediaTime() - start) * 1000,
        ]
        for (key, value) in extra {
            payload[key] = value
        }
        if let anchorKey { payload["anchorKey"] = anchorKey }
        if let shift { payload["shift"] = shift }
        onLayoutReport(payload)
    }

    // MARK: - Collection view

    func collectionView(_: UICollectionView, numberOfItemsInSection _: Int) -> Int {
        layouts.count
    }

    func collectionView(_ collectionView: UICollectionView, cellForItemAt indexPath: IndexPath) -> UICollectionViewCell {
        let cell = collectionView.dequeueReusableCell(
            withReuseIdentifier: MessageListCell.reuseIdentifier,
            for: indexPath
        ) as! MessageListCell
        let row = rows[indexPath.item]
        cell.configure(
            layouts[indexPath.item],
            offset: layout.offset(at: indexPath.item),
            rowKey: row.key,
            // A row laid out again (an image's size arrived) is a new layout.
            identity: "\(row.key):\(ObjectIdentifier(layouts[indexPath.item].root)):\(themeGeneration)",
            background: theme.background,
            avatars: avatars,
            images: images,
            placeholder: theme.secondaryBackground
        )
        showHighlight(in: cell, at: indexPath.item)
        if let arrival = arrivals.removeValue(forKey: row.key) {
            cell.fadeIn(delay: arrival.delay, duration: arrival.duration)
        }
        let key = row.key
        cell.onAccessibilityMenu = { [weak self, weak cell] in
            guard let self, let cell else { return }
            menu.requestMenu(key: key, cell: cell)
        }
        return cell
    }

    func setScrollEnabled(_ enabled: Bool) {
        collectionView.isScrollEnabled = enabled
    }

    /// A row that becomes highlighted starts its highlight then, whether or
    /// not it is on screen, and one scrolled to later shows it as it stands.
    func setHighlightKeys(_ keys: [String]) {
        let now = CACurrentMediaTime()
        highlightStarts = Dictionary(uniqueKeysWithValues: Set(keys).map { ($0, highlightStarts[$0] ?? now) })
        for indexPath in collectionView.indexPathsForVisibleItems {
            if let cell = collectionView.cellForItem(at: indexPath) as? MessageListCell {
                showHighlight(in: cell, at: indexPath.item)
            }
        }
    }

    private func showHighlight(in cell: MessageListCell, at index: Int) {
        guard index < rows.count, index < layouts.count else { return }
        let start = highlightStarts[rows[index].key]
        cell.showHighlight(
            in: layouts[index].messageFrame,
            color: theme.positiveBackground,
            radius: measurer.style?.radius.m ?? 0,
            elapsed: start.map { CACurrentMediaTime() - $0 }
        )
    }

    @objc private func handleKeyboardTouch(_ recognizer: UILongPressGestureRecognizer) {
        guard recognizer.state == .ended, !collectionView.isDragging, !collectionView.isDecelerating else { return }
        let point = recognizer.location(in: collectionView)
        guard !isOnHostedContent(point) else { return }
        if let indexPath = collectionView.indexPathForItem(at: point), indexPath.item < rows.count {
            if rowTapsHandled { return }
            if let cell = collectionView.cellForItem(at: indexPath) as? MessageListCell,
               cell.tapTarget(at: collectionView.convert(point, to: cell)) != nil
            {
                return
            }
        }
        window?.endEditing(true)
    }

    @objc private func handleTap(_ recognizer: UITapGestureRecognizer) {
        let point = recognizer.location(in: collectionView)
        guard !isOnHostedContent(point),
              let indexPath = collectionView.indexPathForItem(at: point), indexPath.item < rows.count
        else { return }
        let key = rows[indexPath.item].key
        if let cell = collectionView.cellForItem(at: indexPath) as? MessageListCell,
           let target = cell.tapTarget(at: collectionView.convert(point, to: cell))
        {
            // "<card>:<control>:<id>", as the row's layout names its targets,
            // or "row:<control>:<id>" for the message's own controls.
            let parts = target.split(separator: ":", maxSplits: 2, omittingEmptySubsequences: false).map(String.init)
            if parts.count == 3, parts[0] == "row", parts[1] == "more" {
                // "See more" is the row's own state, as VoiceMemoTranscription's is.
                measurer.expandTranscription(parts[2])
                update(reason: "images") {}
                return
            }
            if parts.count == 3, parts[0] == "row", parts[1] == "seek",
               let hit = cell.tapTargetFrame(at: collectionView.convert(point, to: cell))
            {
                let fraction = waveformFraction(x: collectionView.convert(point, to: cell).x - hit.frame.minX, width: hit.frame.width)
                onPressControl(["key": key, "control": "seek", "id": "\(fraction)\u{1f}\(parts[2])"])
                return
            }
            if parts.count == 3, parts[0] == "row" {
                var payload: [String: Any] = ["key": key, "control": parts[1], "id": parts[2]]
                // Where the image or video is, in the list's coordinates: the
                // media viewer grows from there, as from develop's trigger.
                if parts[1] == "open",
                   let hit = cell.tapTargetFrame(at: collectionView.convert(point, to: cell)), hit.id == target
                {
                    let frame = cell.convert(hit.frame, to: self)
                    payload["frame"] = ["x": frame.minX, "y": frame.minY, "width": frame.width, "height": frame.height]
                }
                onPressControl(payload)
                return
            }
            if parts.count == 3, let card = Int(parts[0]) {
                onPressCard(["key": key, "card": card, "control": parts[1], "id": parts[2]])
                return
            }
        }
        onPressRow(["key": key])
    }
}

extension TlonMessageListView {
    /// Where along a waveform `x` falls, from 0 to 1. Waveform draws whole
    /// candles only, so its drawn strip can be narrower than its frame, and
    /// the last candle ends one gap short: as VoiceMemoBlock maps a touch.
    func waveformFraction(x: CGFloat, width: CGFloat) -> CGFloat {
        let step: CGFloat = 4
        let extent = floor(width / step) * step - 1
        guard extent > 0 else { return 0 }
        return min(max(x / extent, 0), 1)
    }

    /// The row key, waveform frame (in the collection view) and "row:seek:"
    /// id under a touch, if it is on a voice memo's waveform.
    func scrubTarget(for recognizer: UIGestureRecognizer) -> (key: String, frame: CGRect, id: String)? {
        let point = recognizer.location(in: collectionView)
        guard !isOnHostedContent(point),
              let indexPath = collectionView.indexPathForItem(at: point), indexPath.item < rows.count,
              let cell = collectionView.cellForItem(at: indexPath) as? MessageListCell,
              let hit = cell.tapTargetFrame(at: collectionView.convert(point, to: cell)),
              hit.id.hasPrefix("row:seek:")
        else { return nil }
        if let pan = recognizer as? UIPanGestureRecognizer {
            // Sideways drags only: vertical ones scroll the list.
            let velocity = pan.velocity(in: collectionView)
            guard abs(velocity.x) > abs(velocity.y) else { return nil }
        }
        return (rows[indexPath.item].key, cell.convert(hit.frame, to: collectionView), String(hit.id.dropFirst("row:seek:".count)))
    }

    @objc func handleScrub(_ recognizer: UIPanGestureRecognizer) {
        switch recognizer.state {
        case .began:
            sendScrub("begin", recognizer)
        case .changed:
            sendScrub("move", recognizer)
        case .ended, .cancelled, .failed:
            sendScrub("end", recognizer)
            scrubbing = nil
        default:
            break
        }
    }

    private func sendScrub(_ phase: String, _ recognizer: UIGestureRecognizer) {
        guard let scrubbing else { return }
        let x = recognizer.location(in: collectionView).x - scrubbing.frame.minX
        onScrubVoiceMemo([
            "key": scrubbing.key,
            "phase": phase,
            "fraction": waveformFraction(x: x, width: scrubbing.frame.width),
            "id": scrubbing.id,
        ])
    }
}

/// Lets the scrub begin only on a waveform.
/// Lets a recognizer that only watches run alongside the list's own.
final class SimultaneousGestureDelegate: NSObject, UIGestureRecognizerDelegate {
    func gestureRecognizer(
        _: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith _: UIGestureRecognizer
    ) -> Bool {
        true
    }
}

final class ScrubGestureDelegate: NSObject, UIGestureRecognizerDelegate {
    var shouldBegin: (UIGestureRecognizer) -> Bool = { _ in false }

    func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
        shouldBegin(recognizer)
    }
}

/// The keyboard's frame as last announced, in screen coordinates.
enum KeyboardFrame {
    private(set) static var end: CGRect?
    private static var observer: NSObjectProtocol?

    static func start() {
        guard observer == nil else { return }
        observer = NotificationCenter.default.addObserver(
            forName: UIResponder.keyboardWillChangeFrameNotification,
            object: nil,
            queue: .main
        ) { notification in
            end = (notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
        }
    }
}

/// Where a hosted React view sits inside the collection view, and its height.
private final class HostedSlot {
    let container = UIView()
    private(set) weak var view: UIView?
    var height: CGFloat = 0
    private var observation: NSKeyValueObservation?

    func mount(_ view: UIView, onResize: @escaping () -> Void) {
        self.view = view
        container.addSubview(view)
        observation = view.observe(\.bounds, options: [.new]) { _, _ in
            DispatchQueue.main.async(execute: onResize)
        }
    }

    func unmount(_ view: UIView) {
        guard self.view === view else { return }
        self.view = nil
        observation = nil
    }
}

/// Hosted React content is drawn over the cells, and touches find it first
/// even where a cell was added after it.
private final class MessageCollectionView: UICollectionView {
    var hostedContainers: [UIView] = []

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        for container in hostedContainers where !container.isHidden {
            let local = convert(point, to: container)
            if let hit = container.hitTest(local, with: event) {
                return hit
            }
        }
        return super.hitTest(point, with: event)
    }
}

/// A critically damped spring toward a target read each frame, stepped by its
/// exact solution, as develop's ConversationViewport follows the end. A nil
/// target, or a finger on the list, stops it.
private final class ScrollSpring {
    private weak var scrollView: UIScrollView?
    private var target: (() -> CGFloat?)?
    private var link: CADisplayLink?
    private var velocity: CGFloat = 0
    private var lastTimestamp: CFTimeInterval = 0

    init(scrollView: UIScrollView) {
        self.scrollView = scrollView
    }

    var isRunning: Bool { link != nil }
    var onStop: (() -> Void)?

    /// Retargets a spring already running, keeping its speed.
    func run(to target: @escaping () -> CGFloat?) {
        self.target = target
        guard link == nil else { return }
        velocity = 0
        lastTimestamp = 0
        let link = CADisplayLink(target: SpringStep(self), selector: #selector(SpringStep.step(_:)))
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    func stop() {
        guard let link else { return }
        link.invalidate()
        self.link = nil
        target = nil
        onStop?()
    }

    fileprivate func step(_ link: CADisplayLink) {
        guard let scrollView, !scrollView.isTracking, let target = target?() else {
            stop()
            return
        }
        let dt = lastTimestamp == 0
            ? link.targetTimestamp - link.timestamp
            : min(link.timestamp - lastTimestamp, 1.0 / 30.0)
        lastTimestamp = link.timestamp
        // The scroll view keeps its offset on the pixel grid, so the spring
        // works in whole pixels: its goal is one it can reach.
        let scale = scrollView.window?.screen.scale ?? UIScreen.main.scale
        let goal = (target * scale).rounded()
        let current = (scrollView.contentOffset.y * scale).rounded()
        let omega: CGFloat = 22
        let offset = current - goal
        let decay = exp(-omega * dt)
        let remaining = (offset + (velocity + omega * offset) * dt) * decay
        velocity = (velocity - omega * (velocity + omega * offset) * dt) * decay
        var next = (goal + remaining).rounded()
        if next == current, current != goal {
            // A step under a pixel would be rounded away and leave the list
            // short of its goal for good: the last stretch goes a pixel a
            // frame.
            next += goal > current ? 1 : -1
        }
        // Velocity is in pixels a second.
        let settled = next == goal && abs(velocity) < 10 * scale
        scrollView.contentOffset = CGPoint(x: scrollView.contentOffset.x, y: next / scale)
        if settled {
            stop()
        }
    }
}

/// CADisplayLink retains its target; this breaks the cycle with the spring.
private final class SpringStep {
    private weak var spring: ScrollSpring?

    init(_ spring: ScrollSpring) {
        self.spring = spring
    }

    @objc func step(_ link: CADisplayLink) {
        guard let spring else {
            link.invalidate()
            return
        }
        spring.step(link)
    }
}

/// CADisplayLink retains its target; this breaks the cycle with the list.
private final class KeyboardStep {
    private weak var list: TlonMessageListView?

    init(_ list: TlonMessageListView) {
        self.list = list
    }

    @objc func step(_ link: CADisplayLink) {
        guard let list else {
            link.invalidate()
            return
        }
        list.followKeyboard()
    }
}
