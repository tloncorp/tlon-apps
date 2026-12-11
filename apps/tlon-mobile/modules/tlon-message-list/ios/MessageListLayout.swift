import UIKit

/// Stacks rows top to bottom from heights the list already knows exactly.
/// A conversation shorter than the screen sits at the bottom, against the
/// composer, as chats do.
///
/// Heights are kept unrounded and each row is placed at its rounded top, as
/// Yoga places the views of a React list; `offset(at:)` is how far the
/// unrounded top sits below that, for rounding inside the row.
final class MessageListLayout: UICollectionViewLayout {
    private(set) var heights: [CGFloat] = []
    /// Unrounded tops.
    private var tops: [CGFloat] = []
    private var totalHeight: CGFloat = 0
    private(set) var leadingSpace: CGFloat = 0
    private let scale = UIScreen.main.scale

    func setHeights(_ heights: [CGFloat]) {
        self.heights = heights
        tops = []
        tops.reserveCapacity(heights.count)
        var y: CGFloat = 0
        for height in heights {
            tops.append(y)
            y += height
        }
        totalHeight = PixelGrid.round(y, scale: scale, text: false)
        invalidateLayout()
    }

    func offset(at index: Int) -> CGFloat {
        tops[index] - PixelGrid.round(tops[index], scale: scale, text: false)
    }

    override func prepare() {
        super.prepare()
        guard let collectionView else { return }
        let insets = collectionView.adjustedContentInset
        let visibleHeight = collectionView.bounds.height - insets.top - insets.bottom
        leadingSpace = PixelGrid.round(max(0, visibleHeight - totalHeight), scale: scale, text: false)
    }

    override var collectionViewContentSize: CGSize {
        CGSize(width: collectionView?.bounds.width ?? 0, height: leadingSpace + totalHeight)
    }

    func frame(at index: Int) -> CGRect {
        let top = PixelGrid.round(tops[index], scale: scale, text: false)
        let bottom = PixelGrid.round(tops[index] + heights[index], scale: scale, text: false)
        return CGRect(
            x: 0,
            y: leadingSpace + top,
            width: collectionView?.bounds.width ?? 0,
            height: bottom - top
        )
    }

    /// The first row whose bottom is below `y`, in content coordinates.
    func firstIndex(below y: CGFloat) -> Int? {
        guard !heights.isEmpty else { return nil }
        var low = 0
        var high = heights.count - 1
        let target = y - leadingSpace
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

final class MessageListCell: UICollectionViewCell {
    static let reuseIdentifier = "MessageListCell"

    override init(frame: CGRect) {
        super.init(frame: frame)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private var identity: String?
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
    private var imageItems: [RowDrawItem] = []
    /// Images redrawn at the size they are shown, by source and size.
    private static let fittedImages = NSCache<NSString, UIImage>()
    /// Tables, scrolling sideways, each drawn in a row view of its own.
    private var scrollViews: [(scroll: UIScrollView, content: MessageRowView)] = []
    private weak var images: MessageImageStore?
    private var placeholder: UIColor = .secondarySystemBackground

    /// `identity` changes whenever the drawing would, so a row that comes back
    /// unchanged after an update is not drawn again.
    func configure(
        _ layout: MessageRowLayout,
        offset: CGFloat,
        identity: String,
        background: UIColor,
        avatars: MessageAvatarStore,
        images: MessageImageStore,
        placeholder: UIColor
    ) {
        let identity = "\(identity):\(offset)"
        guard identity != self.identity else { return }
        self.identity = identity
        self.images = images
        self.placeholder = placeholder
        contentView.backgroundColor = background

        var segments: [[RowDrawItem]] = [[]]
        imageItems = []
        var scrollers: [RowDrawItem] = []
        var scrolled: [[RowDrawItem]] = []
        for item in layout.drawItems(offset: offset, scale: UIScreen.main.scale) {
            if let index = item.scroller {
                scrolled[index].append(item)
            } else if item.isScroller {
                scrollers.append(item)
                scrolled.append([])
            } else if item.isImage {
                imageItems.append(item)
                segments.append([])
            } else {
                segments[segments.count - 1].append(item)
            }
        }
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
            let frame = scrollers[index].frame
            view.scroll.isHidden = false
            view.scroll.frame = frame
            view.scroll.contentSize = CGSize(width: contentWidth, height: frame.height)
            view.scroll.contentOffset = .zero
            view.content.frame = CGRect(x: 0, y: 0, width: contentWidth, height: frame.height)
            view.content.avatars = avatars
            view.content.items = scrolled[index]
            contentView.bringSubviewToFront(view.scroll)
        }
        updateImageLayers()
    }

    /// The tap target under `point`, in the cell's coordinates.
    func tapTarget(at point: CGPoint) -> String? {
        for view in segmentViews where !view.isHidden {
            for item in view.items.reversed() {
                if case let .tap(id, _) = item.content, item.frame.contains(point) {
                    return id
                }
            }
        }
        // A message's own small controls answer 6pt around them (hitSlop).
        for view in segmentViews where !view.isHidden {
            for item in view.items.reversed() {
                if case let .tap(id, _) = item.content, id.hasPrefix("row:"),
                   item.frame.insetBy(dx: -6, dy: -6).contains(point)
                {
                    return id
                }
            }
        }
        return nil
    }

    /// An avatar or an image arrived.
    func redraw() {
        for view in segmentViews where !view.isHidden {
            view.setNeedsDisplay()
        }
        updateImageLayers()
    }

    /// An image larger than it is shown, redrawn at that size first, as
    /// expo-image does (ImageUtils' idealSize and resize), so the two scale it
    /// the same way rather than leaving it to the layer's filter.
    private func fitted(_ image: UIImage, src: String, in container: CGSize, cover: Bool) -> UIImage {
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
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        let resized = UIGraphicsImageRenderer(size: ideal, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: ideal))
        }
        Self.fittedImages.setObject(resized, forKey: key)
        return resized
    }

    private func updateImageLayers() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        defer { CATransaction.commit() }
        for (index, view) in imageViews.enumerated() {
            let clip = imageClipViews[index]
            guard index < imageItems.count, case let .image(src, radius, cover) = imageItems[index].content else {
                clip.isHidden = true
                continue
            }
            let item = imageItems[index]
            let layer = view.layer
            clip.isHidden = images?.hasFailed(src) == true
            // Dimmed with the control it is in, as the drawn parts are.
            clip.alpha = item.groupOpacity
            let clipRect = item.clip?.rect ?? item.frame
            clip.frame = clipRect
            clip.layer.cornerRadius = item.clip?.radius ?? 0
            view.frame = item.frame.offsetBy(dx: -clipRect.minX, dy: -clipRect.minY)
            layer.cornerRadius = min(radius, item.frame.width / 2, item.frame.height / 2)
            layer.contentsGravity = cover ? .resizeAspectFill : .resizeAspect
            if let image = images?.image(src) {
                let shown = fitted(image, src: src, in: item.frame.size, cover: cover)
                layer.contents = shown.cgImage
                layer.contentsScale = shown.scale
                layer.backgroundColor = nil
            } else {
                // Filled while it loads, so it reads as an image on its way.
                layer.contents = nil
                layer.backgroundColor = placeholder.cgColor
            }
        }
    }
}

extension RowDrawItem {
    var isImage: Bool {
        if case .image = content { return true }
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
