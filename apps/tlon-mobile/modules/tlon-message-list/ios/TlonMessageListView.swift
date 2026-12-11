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
    /// The message menu a held row opens.
    let menu = MessageListMenu()
    /// The React view drawn after the last row (PostList's
    /// listBottomComponent, such as a bot's thinking indicator).
    private let footerSlot = HostedSlot()
    private var footerHeight: CGFloat { footerSlot.height }
    /// The React content before rows' messages, by row key.
    private var beforeSlots: [String: HostedSlot] = [:]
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
    /// When each highlighted row's highlight began, by key.
    private var highlightStarts: [String: CFTimeInterval] = [:]

    private let layout = MessageListLayout()
    private let collectionView: MessageCollectionView
    private let measurer = MessageRowMeasurer()
    private let avatars = MessageAvatarStore()
    private let images = MessageImageStore()
    private var pendingStyle: MessageListStyle?

    private var rows: [MessageRow] = []
    private var indexByKey: [String: Int] = [:]
    private var layouts: [MessageRowLayout] = []
    private var pendingRows: [MessageRow]?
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
        case end
        /// Rows on screen with their distance from the top of the scroll view.
        /// The first that survives a change is held in place.
        case rows([(key: String, top: CGFloat)])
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
        menu.install(on: collectionView, tap: tap)
        menu.rowAt = { [weak self] point in
            guard let self, !isOnHostedContent(point), let indexPath = collectionView.indexPathForItem(at: point), indexPath.item < rows.count,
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
                collectionView.visibleCells.forEach { ($0 as? MessageListCell)?.redraw() }
            }
        }
        avatars.onChange = { [weak self] in
            self?.collectionView.visibleCells.forEach { ($0 as? MessageListCell)?.redraw() }
        }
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
        collectionView.visibleCells.forEach { ($0 as? MessageListCell)?.redraw() }
    }

    func setStyleJson(_ json: String) {
        do {
            pendingStyle = try JSONDecoder().decode(MessageListStyle.self, from: Data(json.utf8))
        } catch {
            log.error("TlonMessageList: could not decode style: \(error)")
        }
    }

    func commitProps() {
        let newRows = pendingRows
        pendingRows = nil
        update(reason: newRows != nil ? "rows" : "props") {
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
            if let newRows {
                // A set of rows with nothing in common with the last is another
                // conversation: open it afresh rather than hold the old place.
                let isNewConversation = !rows.isEmpty && !newRows.isEmpty
                    && !newRows.contains { indexByKey[$0.key] != nil }
                rows = newRows
                if isNewConversation {
                    resetPlacement()
                }
            }
            if hasPlaced, let initialAnchor, initialAnchor != placedAnchor {
                resetPlacement()
            }
        }
    }

    private func resetPlacement() {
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
    private func update(reason: String, _ change: () -> Void) {
        let start = CACurrentMediaTime()
        let wasDecelerating = collectionView.isDecelerating
        let anchor = hasPlaced ? captureAnchor() : nil
        isUpdating = true
        defer { isUpdating = false }
        change()
        guard bounds.width > 0 else { return }

        let width = bounds.width
        var timings: [String: Double] = [:]
        measurer.windowSize = window?.bounds.size ?? UIScreen.main.bounds.size
        if width != measuredWidth || layouts.count != rows.count || reason == "rows" || reason == "images" || reason == "slots" {
            measuredWidth = width
            var mark = CACurrentMediaTime()
            indexByKey = Dictionary(uniqueKeysWithValues: rows.enumerated().map { ($1.key, $0) })
            let missesBefore = measurer.misses
            layouts = rows.map { measurer.layout(for: $0, width: width) }
            measurer.retainOnly(Set(indexByKey.keys))
            timings["measureMs"] = (CACurrentMediaTime() - mark) * 1000
            timings["measured"] = Double(measurer.misses - missesBefore)
            mark = CACurrentMediaTime()
            layout.setHeights(layouts.map(\.height))
            collectionView.reloadData()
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
        } else if hasPlaced {
            (anchorKey, shift) = restore(anchor)
        } else {
            placeInitially()
        }
        timings["decodeMs"] = reason == "rows" ? decodeMs : 0
        timings["deceleratingBefore"] = wasDecelerating ? 1 : 0
        timings["deceleratingAfter"] = collectionView.isDecelerating ? 1 : 0
        report(reason: reason, anchorKey: anchorKey, shift: shift, start: start, extra: timings)
        isUpdating = false
        scrollStateChanged()
    }

    private func applyInsets() {
        let insets = UIEdgeInsets(
            top: topInset,
            left: 0,
            bottom: footerHeight + bottomInset + safeAreaInsets.bottom + keyboardLift,
            right: 0
        )
        if collectionView.contentInset != insets {
            collectionView.contentInset = insets
            collectionView.verticalScrollIndicatorInsets = insets
        }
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

    private func setOffsetY(_ y: CGFloat) {
        let current = collectionView.contentOffset
        if current.y != y {
            collectionView.contentOffset = CGPoint(x: current.x, y: y)
        }
    }

    private func captureAnchor() -> Anchor? {
        guard !rows.isEmpty, layout.heights.count == rows.count else { return nil }
        if isAtEnd {
            return .end
        }
        let offsetY = collectionView.contentOffset.y
        let visibleTop = offsetY + collectionView.adjustedContentInset.top
        guard let first = layout.firstIndex(below: visibleTop) else { return .end }
        let last = min(rows.count, first + 12)
        return .rows((first ..< last).map { index in
            (key: rows[index].key, top: layout.frame(at: index).minY - offsetY)
        })
    }

    private func restore(_ anchor: Anchor?) -> (String?, CGFloat?) {
        switch anchor {
        case .none:
            return (nil, nil)
        case .end:
            setOffsetY(maxOffsetY)
            return (nil, 0)
        case let .rows(candidates):
            for candidate in candidates {
                guard let index = indexByKey[candidate.key] else { continue }
                let target = layout.frame(at: index).minY - candidate.top
                let offset = clamp(target)
                setOffsetY(offset)
                return (candidate.key, target - offset)
            }
            setOffsetY(clamp(collectionView.contentOffset.y))
            return (nil, nil)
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
        collectionView.alpha = 1
    }

    private func offset(toShow index: Int, centered: Bool) -> CGFloat {
        let frame = layout.frame(at: index)
        let insets = collectionView.adjustedContentInset
        let visibleHeight = collectionView.bounds.height - insets.top - insets.bottom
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
        if id.hasPrefix(Self.beforePrefix) {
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
        childComponentView.removeFromSuperview()
        slotSizeChanged()
    }

    private static let beforePrefix = "NativeMessageListBefore:"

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
    }

    /// Whether a point in the collection view is on hosted React content,
    /// which handles its own touches.
    func isOnHostedContent(_ point: CGPoint) -> Bool {
        beforeSlots.values.contains { !$0.container.isHidden && $0.container.frame.contains(point) }
    }

    // MARK: - Keyboard

    @objc private func keyboardWillChangeFrame(_ notification: Notification) {
        guard let window,
              let info = notification.userInfo,
              let endFrame = (info[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
        else { return }
        let keyboardInWindow = window.convert(endFrame, from: window.screen.coordinateSpace)
        // The composer rides the keyboard, less what it keeps below itself, so
        // the newest row stays above it whether or not this list reaches the
        // bottom of the screen under the composer.
        let keyboardHeight = max(0, window.bounds.maxY - keyboardInWindow.minY)
        let lift = max(0, keyboardHeight - (keyboardOpenedOffset ?? window.safeAreaInsets.bottom))
        guard lift != keyboardLift else { return }
        let duration = info[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        let curve = info[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt ?? 7
        UIView.animate(
            withDuration: duration,
            delay: 0,
            options: [UIView.AnimationOptions(rawValue: curve << 16), .beginFromCurrentState]
        ) {
            self.update(reason: "keyboard") {
                self.keyboardLift = lift
            }
        }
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

    func scrollToEnd(animated: Bool) {
        isOpening = false
        collectionView.setContentOffset(CGPoint(x: 0, y: maxOffsetY), animated: animated)
    }

    func scrollToKey(_ key: String, centered: Bool, animated: Bool) -> Bool {
        guard let index = indexByKey[key] else { return false }
        isOpening = false
        collectionView.setContentOffset(
            CGPoint(x: 0, y: offset(toShow: index, centered: centered)),
            animated: animated
        )
        return true
    }

    // MARK: - Events

    func scrollViewWillBeginDragging(_: UIScrollView) {
        isOpening = false
    }

    func scrollViewDidScroll(_: UIScrollView) {
        scrollStateChanged()
    }

    private func scrollStateChanged() {
        guard hasPlaced, !isUpdating, !rows.isEmpty else { return }
        let offsetY = collectionView.contentOffset.y
        let threshold = collectionView.bounds.height * 1.5
        if offsetY - minOffsetY < threshold, startReachedRowCount != rows.count {
            startReachedRowCount = rows.count
            onStartReached([:])
        }
        if maxOffsetY - offsetY < threshold, endReachedRowCount != rows.count {
            endReachedRowCount = rows.count
            onEndReached([:])
        }

        let insets = collectionView.adjustedContentInset
        let first = layout.firstIndex(below: offsetY + insets.top) ?? 0
        let last = layout.firstIndex(below: offsetY + collectionView.bounds.height - insets.bottom - 0.5)
            ?? rows.count - 1
        let visible: [String: Any] = [
            "firstKey": rows[first].key,
            "lastKey": rows[last].key,
            "isAtEnd": isAtEnd,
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
            if parts.count == 3, parts[0] == "row" {
                onPressControl(["key": key, "control": parts[1], "id": parts[2]])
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
