import SDWebImage
import UIKit

/// Stacks rows top to bottom from heights the list already knows exactly.
/// A conversation shorter than the screen sits at the bottom, against the
/// composer, as chats do.
///
/// The rows start at `origin`, far down the content, with the space above
/// cut off by a negative top inset. Rows added or resized above the reader
/// move the origin up instead of moving the scroll offset: setting the
/// offset mid-fling costs UIKit a frame of momentum, and moving the origin
/// leaves the scroll view alone.
///
/// Heights are kept unrounded and each row is placed at its rounded top, as
/// Yoga places the views of a React list; `offset(at:)` is how far the
/// unrounded top sits below that, for rounding inside the row. The origin is
/// unrounded too: holding a row keeps its unrounded top, so the rows below
/// it round exactly as they did and nothing on screen moves by a pixel.
final class MessageListLayout: UICollectionViewLayout {
    private(set) var heights: [CGFloat] = []
    /// Unrounded tops.
    private var tops: [CGFloat] = []
    /// Unrounded.
    private var totalHeight: CGFloat = 0
    private let scale = UIScreen.main.scale

    /// Where the first row starts, before any leading space; unrounded.
    static let baseOrigin: CGFloat = 400_000
    var origin: CGFloat = baseOrigin
    /// Where the content starts: the origin on the pixel grid.
    var contentTop: CGFloat { PixelGrid.round(origin, scale: scale, text: false) }
    /// The list's own insets: the header and composer space, not the
    /// negative top inset that hides the space above the origin.
    var viewportInsets: UIEdgeInsets = .zero

    /// Where the rows start in the content.
    var rowsTop: CGFloat { origin + leadingSpace }

    func setHeights(_ heights: [CGFloat]) {
        self.heights = heights
        tops = []
        tops.reserveCapacity(heights.count)
        var y: CGFloat = 0
        for height in heights {
            tops.append(y)
            y += height
        }
        totalHeight = y
        invalidateLayout()
    }

    /// A row's top before rounding, in content coordinates.
    func unroundedTop(at index: Int) -> CGFloat {
        rowsTop + tops[index]
    }

    func offset(at index: Int) -> CGFloat {
        let top = unroundedTop(at: index)
        return top - PixelGrid.round(top, scale: scale, text: false)
    }

    /// Space above the rows of a conversation shorter than the screen.
    var leadingSpace: CGFloat {
        guard let collectionView else { return 0 }
        let visibleHeight = collectionView.bounds.height - viewportInsets.top - viewportInsets.bottom
        let rows = PixelGrid.round(totalHeight, scale: scale, text: false)
        return PixelGrid.round(max(0, visibleHeight - rows), scale: scale, text: false)
    }

    override var collectionViewContentSize: CGSize {
        CGSize(
            width: collectionView?.bounds.width ?? 0,
            height: PixelGrid.round(rowsTop + totalHeight, scale: scale, text: false)
        )
    }

    func frame(at index: Int) -> CGRect {
        let top = PixelGrid.round(rowsTop + tops[index], scale: scale, text: false)
        let bottom = PixelGrid.round(rowsTop + tops[index] + heights[index], scale: scale, text: false)
        return CGRect(
            x: 0,
            y: top,
            width: collectionView?.bounds.width ?? 0,
            height: bottom - top
        )
    }

    /// The first row whose bottom is below `y`, in content coordinates.
    func firstIndex(below y: CGFloat) -> Int? {
        guard !heights.isEmpty else { return nil }
        var low = 0
        var high = heights.count - 1
        let target = y - rowsTop
        while low < high {
            let mid = (low + high) / 2
            if tops[mid] + heights[mid] <= target {
                low = mid + 1
            } else {
                high = mid
            }
        }
        return tops[low] + heights[low] > target ? low : nil
    }

    override func layoutAttributesForElements(in rect: CGRect) -> [UICollectionViewLayoutAttributes]? {
        guard let first = firstIndex(below: rect.minY) else { return [] }
        var result: [UICollectionViewLayoutAttributes] = []
        var index = first
        while index < heights.count {
            let frame = frame(at: index)
            if frame.minY >= rect.maxY { break }
            result.append(attributes(at: index, frame: frame))
            index += 1
        }
        return result
    }

    override func layoutAttributesForItem(at indexPath: IndexPath) -> UICollectionViewLayoutAttributes? {
        guard indexPath.item < heights.count else { return nil }
        return attributes(at: indexPath.item, frame: frame(at: indexPath.item))
    }

    override func shouldInvalidateLayout(forBoundsChange newBounds: CGRect) -> Bool {
        guard let collectionView else { return false }
        return newBounds.size != collectionView.bounds.size
    }

    private func attributes(at index: Int, frame: CGRect) -> UICollectionViewLayoutAttributes {
        let attributes = UICollectionViewLayoutAttributes(forCellWith: IndexPath(item: index, section: 0))
        attributes.frame = frame
        return attributes
    }
}

/// A row's control for VoiceOver: activating it runs the control.
private final class RowControlElement: UIAccessibilityElement {
    var activate: (() -> Bool)?

    override func accessibilityActivate() -> Bool {
        activate?() ?? false
    }
}

final class MessageListCell: UICollectionViewCell {
    static let reuseIdentifier = "MessageListCell"

    override init(frame: CGRect) {
        super.init(frame: frame)
        highlightView.isUserInteractionEnabled = false
        highlightView.isHidden = true
        contentView.addSubview(highlightView)
        // As ChatMessage: a "Post" holding its texts and controls as
        // elements of their own, with ChatMessage's test ids, each with the
        // message menu as an action.
        isAccessibilityElement = false
        accessibilityIdentifier = "Post"
    }

    /// Opens the row's message menu, for VoiceOver's "Message actions".
    var onAccessibilityMenu: (() -> Void)? {
        didSet {
            let actions = menuActions
            for case let element as UIAccessibilityElement in contentView.accessibilityElements ?? [] {
                element.accessibilityCustomActions = actions
            }
        }
    }

    /// Runs a control as a touch on it does, for VoiceOver: its tap id and
    /// frame in the cell. Answers whether it ran.
    var onAccessibilityTap: ((String, CGRect) -> Bool)?

    private var menuActions: [UIAccessibilityCustomAction]? {
        onAccessibilityMenu == nil ? nil : [
            UIAccessibilityCustomAction(name: "Message actions") { [weak self] _ in
                self?.onAccessibilityMenu?()
                return true
            },
        ]
    }

    /// The row's accessibility elements: each control, as a button labeled
    /// with the text inside it, and with ChatMessage's test id where it has
    /// one; each other text; and each marked part. `scrollerOrigins` places
    /// what is drawn in a scroller.
    private func buildAccessibilityElements(_ items: [RowDrawItem], scrollerOrigins: [CGPoint], images: MessageImageStore) {
        func frame(of item: RowDrawItem) -> CGRect {
            guard let index = item.scroller, index < scrollerOrigins.count else { return item.frame }
            return item.frame.offsetBy(dx: scrollerOrigins[index].x, dy: scrollerOrigins[index].y)
        }
        // Controls, by their tap group. A waveform is scrubbed by touch and
        // its voice memo's play button stands for it.
        var controls: [Int: (tap: String, frame: CGRect, texts: [String])] = [:]
        var order: [(y: CGFloat, x: CGFloat, element: () -> UIAccessibilityElement)] = []
        for item in items {
            if case let .tap(id, _, _) = item.content, let group = item.group, !id.hasPrefix("row:seek:") {
                controls[group] = (id, frame(of: item), [])
            }
        }
        for item in items {
            if let src = item.unlessLoaded, !images.hasFailed(src) { continue }
            switch item.content {
            case let .text(text, _):
                if let group = item.group, controls[group] != nil {
                    controls[group]?.texts.append(text.string)
                    continue
                }
                let itemFrame = frame(of: item)
                order.append((itemFrame.minY, itemFrame.minX, { [unowned self] in
                    let element = UIAccessibilityElement(accessibilityContainer: contentView)
                    element.accessibilityLabel = text.string
                    element.accessibilityTraits = .staticText
                    element.accessibilityFrameInContainerSpace = itemFrame
                    return element
                }))
            case let .marker(id):
                let itemFrame = frame(of: item)
                order.append((itemFrame.minY, itemFrame.minX, { [unowned self] in
                    let element = UIAccessibilityElement(accessibilityContainer: contentView)
                    element.accessibilityIdentifier = id
                    element.accessibilityFrameInContainerSpace = itemFrame
                    return element
                }))
            default:
                break
            }
        }
        for control in controls.values {
            order.append((control.frame.minY, control.frame.minX, { [unowned self] in
                let element = RowControlElement(accessibilityContainer: contentView)
                element.accessibilityIdentifier = Self.testID(forTap: control.tap)
                element.accessibilityLabel = control.texts.isEmpty
                    ? Self.accessibilityLabel(forTap: control.tap)
                    : control.texts.joined(separator: " ")
                element.accessibilityTraits = .button
                element.accessibilityFrameInContainerSpace = control.frame
                element.activate = { [weak self] in
                    self?.onAccessibilityTap?(control.tap, control.frame) ?? false
                }
                return element
            }))
        }
        let actions = menuActions
        let elements = order
            .sorted { ($0.y, $0.x) < ($1.y, $1.x) }
            .map { entry in
                let element = entry.element()
                element.accessibilityCustomActions = actions
                return element
            }
        // On the content view: a collection view cell answers for its own
        // elements, and automation (XCUITest, so Maestro) then sees its
        // drawing views instead.
        contentView.accessibilityElements = elements
        if #available(iOS 17.0, *) {
            contentView.automationElements = elements
        }
    }

    /// A label for a control with no text of its own, as the React row's
    /// accessibilityLabel gives it where it has one.
    static func accessibilityLabel(forTap id: String) -> String? {
        let parts = id.split(separator: ":", maxSplits: 2, omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 3, parts[0] == "row" else { return nil }
        switch parts[1] {
        case "feedback":
            return [
                "up": "Rate bot reply positively",
                "down": "Rate bot reply negatively",
                "lens": "View bot run",
            ][parts[2]]
        case "author": return "Profile"
        case "copy": return "Copy"
        case "voicememo": return "Play voice memo"
        case "open":
            switch parts[2].split(separator: "\u{1f}", maxSplits: 1).first {
            case "image": return "Image"
            case "video": return "Video"
            case "file": return "File"
            default: return "Link"
            }
        default: return nil
        }
    }

    /// The test id the React row gives the control a native tap target
    /// stands for, if any.
    static func testID(forTap id: String) -> String? {
        let parts = id.split(separator: ":", maxSplits: 2, omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 3 else { return nil }
        if parts[0] == "row" {
            switch parts[1] {
            case "reaction": return "ReactionDisplay"
            case "feedback": return ["up": "BotFeedbackUp", "down": "BotFeedbackDown", "lens": "ContextLensPostButton"][parts[2]]
            default: return nil
            }
        }
        // A bot card's control: "<card>:<control>:<id>".
        guard Int(parts[0]) != nil else { return nil }
        let fields = parts[2].split(separator: "\u{1f}", omittingEmptySubsequences: false).map(String.init)
        switch parts[1] {
        case "button":
            return parts[2].isEmpty ? nil : "A2UIButton-\(parts[2])"
        case "choice":
            return fields.count == 2 ? "A2UIChoice-\(fields[1])" : nil
        case "smallChoice":
            guard fields.count == 3 else { return nil }
            switch fields[1] {
            case "option": return "A2UISmallChoice-\(fields[2])"
            case "custom": return "A2UISmallChoiceCustom"
            case "submit": return "A2UISmallChoiceSubmit"
            default: return nil
            }
        case "mcp":
            guard fields.count == 3 else { return nil }
            switch fields[1] {
            case "submit": return "A2UIMcpConnectSubmit"
            case "complete": return "A2UIMcpConnectComplete"
            default: return fields[2].isEmpty ? "A2UIMcpConnectSeeAll" : "A2UIMcpConnect-\(fields[2])"
            }
        case "retry":
            return "A2UIAutoProvisionRetry"
        default:
            return nil
        }
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private var identity: String?
    private var rowKey: String?
    /// ChatMessageHighlight: the message filled with $positiveBackground,
    /// under everything drawn in the row.
    private let highlightView = UIView()
    /// The row's drawing, cut at each image: what is drawn before an image in
    /// the row goes under it, what comes after goes over it, as the React
    /// views it replaces stack. Clear, so the images and the cell's background
    /// show through.
    private var segmentViews: [MessageRowView] = []
    /// Images, as layers between the drawing's segments, because that is how
    /// expo-image shows them: a CALayer scales the bitmap and rounds its
    /// corners, and redrawing it through CoreGraphics filters it differently.
    private var imageViews: [UIView] = []
    /// Each image's clip, from the frame it sits in.
    private var imageClipViews: [UIView] = []
    /// Players for animated images (GIFs), over their image view, made when
    /// one is first shown. Still images stay layers.
    private var animatedViews: [Int: SDAnimatedImageView] = [:]
    private var imageItems: [RowDrawItem] = []
    /// The images this row shows.
    var imageSources: [String] {
        imageItems.compactMap { item in
            if case let .image(src, _, _) = item.content { return src }
            return nil
        }
    }
    private var spinnerViews: [UIActivityIndicatorView] = []
    /// Images redrawn at the size they are shown, by source and size.
    private static let fittedImages: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.totalCostLimit = 120 * 1024 * 1024
        return cache
    }()
    /// Tables, scrolling sideways, each drawn in a row view of its own.
    private var scrollViews: [(scroll: UIScrollView, content: MessageRowView)] = []
    /// Fades in a row that has scroll views, which would cover them if they
    /// were drawn with the rest.
    private let fadesView: MessageRowView = {
        let view = MessageRowView()
        view.isOpaque = false
        view.backgroundColor = .clear
        view.isUserInteractionEnabled = false
        return view
    }()
    private weak var images: MessageImageStore?
    private var placeholder: UIColor = .secondarySystemBackground
    /// The tap target under a held finger, drawn in its pressed style.
    private var pressed: (group: Int, press: TapStyle.Press)?

    /// `identity` changes whenever the drawing would, so a row that comes back
    /// unchanged after an update is not drawn again.
    func configure(
        _ layout: MessageRowLayout,
        offset: CGFloat,
        rowKey: String,
        identity: String,
        background: UIColor,
        avatars: MessageAvatarStore,
        images: MessageImageStore,
        placeholder: UIColor
    ) {
        let identity = "\(identity):\(offset)"
        guard identity != self.identity else { return }
        self.identity = identity
        // The same row drawn again (Copy turned to "Copied", an image loaded)
        // keeps where its tables and code were scrolled, as a mounted
        // ScrollView does; another row starts at the left.
        let keptOffsets = rowKey == self.rowKey ? scrollViews.map(\.scroll.contentOffset.x) : []
        let imagesBefore = rowKey == self.rowKey ? imageSources : []
        self.rowKey = rowKey
        pressed = nil
        self.images = images
        self.placeholder = placeholder
        contentView.backgroundColor = background

        var segments: [[RowDrawItem]] = [[]]
        imageItems = []
        var spinners: [RowDrawItem] = []
        var scrollers: [RowDrawItem] = []
        var scrolled: [[RowDrawItem]] = []
        var fades: [RowDrawItem] = []
        let drawItems = layout.drawItems(offset: offset, scale: UIScreen.main.scale)
        buildAccessibilityElements(
            drawItems,
            scrollerOrigins: drawItems.filter(\.isScroller).map(\.frame.origin),
            images: images
        )
        for item in drawItems {
            if let index = item.scroller {
                scrolled[index].append(item)
            } else if item.isScroller {
                scrollers.append(item)
                scrolled.append([])
            } else if item.isImage {
                imageItems.append(item)
                segments.append([])
            } else if item.isSpinner {
                spinners.append(item)
            } else if item.isFade, !scrollers.isEmpty {
                fades.append(item)
            } else {
                segments[segments.count - 1].append(item)
            }
        }
        images.replace(imagesBefore, with: imageSources)
        while segmentViews.count < segments.count {
            let view = MessageRowView()
            view.isOpaque = false
            view.backgroundColor = .clear
            view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            contentView.addSubview(view)
            segmentViews.append(view)
        }
        while imageViews.count < imageItems.count {
            let clip = UIView()
            clip.isUserInteractionEnabled = false
            clip.layer.masksToBounds = true
            let view = UIView()
            view.layer.masksToBounds = true
            clip.addSubview(view)
            contentView.addSubview(clip)
            imageClipViews.append(clip)
            imageViews.append(view)
        }
        for (index, view) in segmentViews.enumerated() {
            view.isHidden = index >= segments.count
            view.frame = contentView.bounds
            view.avatars = avatars
            view.images = images
            view.pressed = nil
            view.items = index < segments.count ? segments[index] : []
        }
        // Stack them in drawing order.
        for index in segments.indices {
            contentView.bringSubviewToFront(segmentViews[index])
            if index < imageItems.count {
                contentView.bringSubviewToFront(imageClipViews[index])
            }
        }
        while scrollViews.count < scrollers.count {
            let scroll = UIScrollView()
            scroll.showsHorizontalScrollIndicator = false
            scroll.showsVerticalScrollIndicator = false
            scroll.alwaysBounceVertical = false
            let content = MessageRowView()
            content.isOpaque = false
            content.backgroundColor = .clear
            scroll.addSubview(content)
            contentView.addSubview(scroll)
            scrollViews.append((scroll, content))
        }
        for (index, view) in scrollViews.enumerated() {
            guard index < scrollers.count, case let .scroller(contentWidth) = scrollers[index].content else {
                view.scroll.isHidden = true
                continue
            }
            let item = scrollers[index]
            // A scroll view draws past the row, so what a box cuts off is left
            // out of its frame.
            let frame = item.clip.map { item.frame.intersection($0.rect) } ?? item.frame
            view.scroll.isHidden = frame.isEmpty
            guard !frame.isEmpty else { continue }
            view.scroll.frame = frame
            view.scroll.contentSize = CGSize(width: contentWidth, height: frame.height)
            let kept = index < keptOffsets.count ? keptOffsets[index] : 0
            view.scroll.contentOffset = CGPoint(x: min(kept, max(0, contentWidth - frame.width)), y: 0)
            view.content.frame = CGRect(
                x: 0,
                y: item.frame.minY - frame.minY,
                width: contentWidth,
                height: item.frame.height
            )
            view.content.avatars = avatars
            view.content.items = scrolled[index]
            contentView.bringSubviewToFront(view.scroll)
        }
        fadesView.items = fades
        fadesView.pressed = nil
        if fades.isEmpty {
            fadesView.removeFromSuperview()
        } else {
            fadesView.frame = contentView.bounds
            contentView.addSubview(fadesView)
        }
        while spinnerViews.count < spinners.count {
            let spinner = UIActivityIndicatorView(style: .medium)
            spinner.isUserInteractionEnabled = false
            contentView.addSubview(spinner)
            spinnerViews.append(spinner)
        }
        for (index, spinner) in spinnerViews.enumerated() {
            guard index < spinners.count else {
                spinner.stopAnimating()
                spinner.isHidden = true
                continue
            }
            let frame = spinners[index].frame
            spinner.isHidden = false
            spinner.center = CGPoint(x: frame.midX, y: frame.midY)
            spinner.alpha = spinners[index].groupOpacity
            spinner.startAnimating()
            contentView.bringSubviewToFront(spinner)
        }
        updateImageLayers()
    }

    /// The tap target under `point`, in the cell's coordinates: a control,
    /// else a link or mention in the text there, else a control whose
    /// hitSlop reaches it.
    func tapTarget(at point: CGPoint) -> String? {
        if let item = exactTapItem(at: point), case let .tap(id, _, _) = item.content {
            return id
        }
        for view in segmentViews where !view.isHidden {
            if let id = linkTarget(at: point, in: view) { return id }
        }
        for (scroll, content) in scrollViews where !scroll.isHidden && scroll.frame.contains(point) {
            if let id = linkTarget(at: content.convert(point, from: contentView), in: content) { return id }
        }
        guard let item = tapItem(at: point), case let .tap(id, _, _) = item.content else { return nil }
        return id
    }

    /// The tap id of a link or mention in the text under `point`, in the
    /// view's coordinates.
    private func linkTarget(at point: CGPoint, in view: MessageRowView) -> String? {
        for item in view.items.reversed() {
            guard case let .text(text, inset) = item.content, item.frame.contains(point) else { continue }
            let local = CGPoint(x: point.x - item.frame.minX - inset.x, y: point.y - item.frame.minY - inset.y)
            if let press = text.press(at: local) {
                return "row:open:\(press)"
            }
        }
        return nil
    }

    /// The tap target under `point` and its frame in the cell, counting its
    /// hitSlop: for a control that also cares where it was touched.
    func tapTargetFrame(at point: CGPoint) -> (id: String, frame: CGRect)? {
        guard let item = tapItem(at: point), case let .tap(id, _, _) = item.content else { return nil }
        return (id, item.frame)
    }

    private func exactTapItem(at point: CGPoint) -> RowDrawItem? {
        segmentViews.filter { !$0.isHidden }.flatMap(\.items).filter(\.isTap).reversed()
            .first { $0.frame.contains(point) }
    }

    /// The innermost tap target under `point`, then any whose hitSlop
    /// reaches it.
    private func tapItem(at point: CGPoint) -> RowDrawItem? {
        let taps = segmentViews.filter { !$0.isHidden }.flatMap(\.items).filter(\.isTap).reversed()
        if let item = taps.first(where: { $0.frame.contains(point) }) {
            return item
        }
        return taps.first { item in
            guard case let .tap(_, _, style) = item.content else { return false }
            return item.frame.inset(by: UIEdgeInsets(
                top: -style.slop.top,
                left: -style.slop.left,
                bottom: -style.slop.bottom,
                right: -style.slop.right
            )).contains(point)
        }
    }

    // As a Pressable's pressStyle shows: from the touch (after the list's
    // short delay, so a scroll never lights a control) until it lifts, moves
    // off the control, or turns into a scroll.
    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        super.touchesBegan(touches, with: event)
        guard let point = touches.first?.location(in: contentView),
              let item = tapItem(at: point), let group = item.group,
              case let .tap(_, _, style) = item.content
        else { return }
        if case .none = style.press { return }
        setPressed((group, style.press))
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        super.touchesMoved(touches, with: event)
        guard let pressed, let point = touches.first?.location(in: contentView) else { return }
        if tapItem(at: point)?.group != pressed.group {
            setPressed(nil)
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        super.touchesEnded(touches, with: event)
        setPressed(nil)
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        super.touchesCancelled(touches, with: event)
        setPressed(nil)
    }

    private func setPressed(_ value: (group: Int, press: TapStyle.Press)?) {
        guard value?.group != pressed?.group else { return }
        pressed = value
        for view in segmentViews {
            view.pressed = value
        }
        fadesView.pressed = value
        updateImageLayers()
    }

    /// Shows the highlight as it stands `elapsed` seconds after it began: held
    /// for 3s, then faded out over 2s, as ChatMessageHighlight animates.
    func showHighlight(in frame: CGRect?, color: UIColor, radius: CGFloat, elapsed: CFTimeInterval?) {
        highlightView.layer.removeAllAnimations()
        let hold: CFTimeInterval = 3
        let fade: CFTimeInterval = 2
        guard let frame, let elapsed, elapsed < hold + fade else {
            highlightView.isHidden = true
            return
        }
        highlightView.isHidden = false
        highlightView.frame = frame
        highlightView.backgroundColor = color
        highlightView.layer.cornerRadius = radius
        highlightView.layer.cornerCurve = .circular
        // Reanimated's withTiming eases in and out by default.
        let animation = CABasicAnimation(keyPath: "opacity")
        animation.fromValue = 1
        animation.toValue = 0
        animation.duration = fade
        animation.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        animation.beginTime = highlightView.layer.convertTime(CACurrentMediaTime(), from: nil) + hold - elapsed
        animation.fillMode = .both
        animation.isRemovedOnCompletion = false
        highlightView.layer.opacity = 1
        highlightView.layer.add(animation, forKey: "highlight")
    }

    /// A row that just arrived: PostArrival's fade, from transparent.
    func fadeIn(delay: TimeInterval, duration: TimeInterval) {
        contentView.layer.removeAnimation(forKey: "arrival")
        let animation = CABasicAnimation(keyPath: "opacity")
        animation.fromValue = 0
        animation.toValue = 1
        animation.duration = duration
        // react-native-ease's easeInOut.
        animation.timingFunction = CAMediaTimingFunction(controlPoints: 0.42, 0, 0.58, 1)
        animation.beginTime = contentView.layer.convertTime(CACurrentMediaTime(), from: nil) + delay
        animation.fillMode = .backwards
        contentView.layer.add(animation, forKey: "arrival")
    }

    override func prepareForReuse() {
        super.prepareForReuse()
        contentView.layer.removeAnimation(forKey: "arrival")
    }

    /// An image arrived: only the image layers change.
    func showImages() {
        updateImageLayers()
    }

    /// An image failed or loaded after failing: its layers change, and so do
    /// the parts of the row that draw a fallback in its place.
    func showImageFallbacks() {
        updateImageLayers()
        for view in segmentViews where !view.isHidden && view.drawsFallbacks {
            view.setNeedsDisplay()
        }
    }

    /// An avatar arrived: redraw the parts of the row that draw avatars.
    func redrawAvatars() {
        for view in segmentViews where !view.isHidden && view.drawsAvatars {
            view.setNeedsDisplay()
        }
    }

    /// Fittings in progress, and the cells waiting on each.
    private static var fitting: [NSString: NSHashTable<MessageListCell>] = [:]
    private static let fitQueue = DispatchQueue(label: "io.tlon.message-list.fit", qos: .userInitiated, attributes: .concurrent)

    /// An image larger than it is shown, redrawn at that size first, as
    /// expo-image does (ImageUtils' idealSize and resize), so the two scale it
    /// the same way rather than leaving it to the layer's filter. The redraw
    /// of a large photo takes longer than a frame, so it runs off the main
    /// thread; nil until it is ready, when the cells waiting on it update.
    private func fitted(_ image: UIImage, src: String, in container: CGSize, cover: Bool) -> UIImage? {
        let pixels = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
        guard pixels.width > 0, pixels.height > 0, container.width > 0, container.height > 0 else { return image }
        let widthRatio = container.width / pixels.width
        let heightRatio = container.height / pixels.height
        let ratio = cover ? max(widthRatio, heightRatio) : min(widthRatio, heightRatio)
        let ideal = CGSize(width: (pixels.width * ratio).rounded(.up), height: (pixels.height * ratio).rounded(.up))
        let scale = window?.screen.scale ?? UIScreen.main.scale
        guard pixels.width > ideal.width * scale, pixels.height > ideal.height * scale else { return image }
        let key = "\(src)|\(ideal.width)x\(ideal.height)" as NSString
        if let cached = Self.fittedImages.object(forKey: key) { return cached }
        if let waiting = Self.fitting[key] {
            waiting.add(self)
            return nil
        }
        let waiting = NSHashTable<MessageListCell>.weakObjects()
        waiting.add(self)
        Self.fitting[key] = waiting
        Self.fitQueue.async {
            let format = UIGraphicsImageRendererFormat()
            format.scale = scale
            let resized = UIGraphicsImageRenderer(size: ideal, format: format).image { _ in
                image.draw(in: CGRect(origin: .zero, size: ideal))
            }
            DispatchQueue.main.async {
                Self.fittedImages.setObject(resized, forKey: key, cost: Int(ideal.width * ideal.height * scale * scale * 4))
                let cells = Self.fitting.removeValue(forKey: key)?.allObjects ?? []
                cells.forEach { $0.updateImageLayers() }
            }
        }
        return nil
    }

    private func animatedView(at index: Int) -> SDAnimatedImageView {
        if let player = animatedViews[index] { return player }
        let player = SDAnimatedImageView()
        player.isUserInteractionEnabled = false
        player.layer.masksToBounds = true
        imageViews[index].addSubview(player)
        animatedViews[index] = player
        return player
    }

    private func pressedOpacity(_ group: Int?) -> CGFloat {
        guard let pressed, pressed.group == group, case let .opacity(value) = pressed.press else { return 1 }
        return value
    }

    private func updateImageLayers() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        defer { CATransaction.commit() }
        for (index, view) in imageViews.enumerated() {
            let clip = imageClipViews[index]
            guard index < imageItems.count, case let .image(src, radius, cover) = imageItems[index].content else {
                clip.isHidden = true
                animatedViews[index]?.image = nil
                continue
            }
            let item = imageItems[index]
            let layer = view.layer
            clip.isHidden = images?.hasFailed(src) == true
            // Dimmed with the control it is in, as the drawn parts are.
            clip.alpha = item.groupOpacity * pressedOpacity(item.group)
            let clipRect = item.clip?.rect ?? item.frame
            clip.frame = clipRect
            clip.layer.cornerRadius = item.clip?.radius ?? 0
            view.frame = item.frame.offsetBy(dx: -clipRect.minX, dy: -clipRect.minY)
            layer.cornerRadius = min(radius, item.frame.width / 2, item.frame.height / 2)
            layer.contentsGravity = cover ? .resizeAspectFill : .resizeAspect
            if showImage(src, at: index, cover: cover) { continue }
            if let standIn = images?.standIn(for: src), showImage(standIn, at: index, cover: cover) { continue }
            // Filled while it loads, so it reads as an image on its way.
            animatedViews[index]?.image = nil
            layer.contents = nil
            layer.backgroundColor = placeholder.cgColor
        }
    }

    /// False when the image is not ready to show.
    private func showImage(_ src: String, at index: Int, cover: Bool) -> Bool {
        guard let image = images?.image(src) else { return false }
        let view = imageViews[index]
        if image.isAnimatedImage {
            // Played, as expo-image plays it, rather than drawn from its
            // first frame.
            let player = animatedView(at: index)
            player.frame = view.bounds
            player.layer.cornerRadius = view.layer.cornerRadius
            player.contentMode = cover ? .scaleAspectFill : .scaleAspectFit
            if player.image !== image { player.image = image }
            view.layer.contents = nil
            view.layer.backgroundColor = nil
            return true
        }
        guard let shown = fitted(image, src: src, in: imageItems[index].frame.size, cover: cover) else { return false }
        animatedViews[index]?.image = nil
        view.layer.contents = shown.cgImage
        view.layer.contentsScale = shown.scale
        view.layer.backgroundColor = nil
        return true
    }
}

private extension UIImage {
    /// More than one frame, held as UIImage frames or an SDAnimatedImage
    /// (the shared cache can hand back either).
    var isAnimatedImage: Bool {
        if let animated = self as? SDAnimatedImage { return animated.animatedImageFrameCount > 1 }
        return (images?.count ?? 0) > 1
    }
}

extension RowDrawItem {
    var isImage: Bool {
        if case .image = content { return true }
        return false
    }

    var isSpinner: Bool {
        if case .spinner = content { return true }
        return false
    }

    var isFade: Bool {
        if case .fade = content { return true }
        return false
    }

    var isScroller: Bool {
        if case .scroller = content { return true }
        return false
    }

    var isTap: Bool {
        if case .tap = content { return true }
        return false
    }
}
