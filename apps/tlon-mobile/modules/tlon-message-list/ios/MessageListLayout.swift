import UIKit

/// Stacks rows top to bottom from heights the list already knows exactly.
/// A conversation shorter than the screen sits at the bottom, against the
/// composer, as chats do.
final class MessageListLayout: UICollectionViewLayout {
    private(set) var heights: [CGFloat] = []
    private var tops: [CGFloat] = []
    private var totalHeight: CGFloat = 0
    private(set) var leadingSpace: CGFloat = 0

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

    override func prepare() {
        super.prepare()
        guard let collectionView else { return }
        let insets = collectionView.adjustedContentInset
        let visibleHeight = collectionView.bounds.height - insets.top - insets.bottom
        leadingSpace = max(0, visibleHeight - totalHeight)
    }

    override var collectionViewContentSize: CGSize {
        CGSize(width: collectionView?.bounds.width ?? 0, height: leadingSpace + totalHeight)
    }

    func frame(at index: Int) -> CGRect {
        CGRect(
            x: 0,
            y: leadingSpace + tops[index],
            width: collectionView?.bounds.width ?? 0,
            height: heights[index]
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

    let rowView = MessageRowView()

    override init(frame: CGRect) {
        super.init(frame: frame)
        rowView.frame = contentView.bounds
        rowView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        contentView.addSubview(rowView)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private var identity: String?

    /// `identity` changes whenever the drawing would, so a row that comes back
    /// unchanged after an update is not drawn again.
    func configure(_ layout: MessageRowLayout, identity: String, background: UIColor) {
        guard identity != self.identity else { return }
        self.identity = identity
        rowView.backgroundColor = background
        rowView.rowLayout = layout
    }
}
