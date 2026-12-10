import UIKit

/// Everything a row draws, already positioned. The height is exact, because the
/// same attributed strings and rectangles are used to measure and to draw, so
/// the list never has to guess a row's height and correct it later.
struct MessageRowLayout {
    enum Item {
        case text(NSAttributedString, CGRect)
        case box(CGRect, fill: UIColor?, stroke: UIColor?, radius: CGFloat)
    }

    let height: CGFloat
    let items: [Item]
}

private enum Metrics {
    static let sideInset: CGFloat = 16
    static let rowVerticalPadding: CGFloat = 2
    static let blockGap: CGFloat = 12
    static let dividerVerticalPadding: CGFloat = 16
    static let pillHorizontalPadding: CGFloat = 12
    static let pillVerticalPadding: CGFloat = 4
    static let authorGap: CGFloat = 4
    static let contentGap: CGFloat = 8
    static let codePadding: CGFloat = 10
    static let placeholderPadding: CGFloat = 8
    static let cornerRadius: CGFloat = 8
}

final class MessageRowMeasurer {
    var theme = MessageListTheme() {
        didSet { cache.removeAll() }
    }

    private struct CacheEntry {
        let hash: String
        let width: CGFloat
        let layout: MessageRowLayout
    }

    private var cache: [String: CacheEntry] = [:]
    private(set) var misses = 0
    private let scale = UIScreen.main.scale

    func layout(for row: MessageRow, width: CGFloat) -> MessageRowLayout {
        if let entry = cache[row.key], entry.hash == row.hash, entry.width == width {
            return entry.layout
        }
        misses += 1
        let layout = measure(row, width: width)
        cache[row.key] = CacheEntry(hash: row.hash, width: width, layout: layout)
        return layout
    }

    func retainOnly(_ keys: Set<String>) {
        if cache.count > keys.count * 2 + 200 {
            cache = cache.filter { keys.contains($0.key) }
        }
    }

    // MARK: - Measuring

    private func measure(_ row: MessageRow, width: CGFloat) -> MessageRowLayout {
        var items: [MessageRowLayout.Item] = []
        var y = Metrics.rowVerticalPadding + (row.startsBlock ? Metrics.blockGap : 0)
        let contentWidth = max(0, width - Metrics.sideInset * 2)

        if let label = row.unreadDivider ?? row.dayDivider {
            let isUnread = row.unreadDivider != nil
            let text = NSAttributedString(
                string: label,
                attributes: textAttributes(
                    font: .systemFont(ofSize: 14),
                    lineHeight: 20,
                    color: isUnread ? theme.positiveText : theme.secondaryText
                )
            )
            let textSize = size(of: text, width: contentWidth - Metrics.pillHorizontalPadding * 2, lines: 1)
            let pill = CGRect(
                x: snap((width - textSize.width) / 2 - Metrics.pillHorizontalPadding),
                y: y + Metrics.dividerVerticalPadding,
                width: snap(textSize.width + Metrics.pillHorizontalPadding * 2),
                height: textSize.height + Metrics.pillVerticalPadding * 2
            )
            items.append(.box(
                pill,
                fill: isUnread ? theme.positive : theme.border,
                stroke: nil,
                radius: pill.height / 2
            ))
            items.append(.text(text, CGRect(
                x: pill.minX + Metrics.pillHorizontalPadding,
                y: pill.minY + Metrics.pillVerticalPadding,
                width: textSize.width,
                height: textSize.height
            )))
            y = pill.maxY + Metrics.dividerVerticalPadding
        }

        if let author = row.author {
            let line = NSMutableAttributedString(
                string: author.name,
                attributes: textAttributes(
                    font: .systemFont(ofSize: 14, weight: .semibold),
                    lineHeight: 20,
                    color: theme.text
                )
            )
            if !author.time.isEmpty {
                line.append(NSAttributedString(
                    string: "  " + author.time,
                    attributes: textAttributes(
                        font: .systemFont(ofSize: 12),
                        lineHeight: 20,
                        color: theme.secondaryText
                    )
                ))
            }
            let lineSize = size(of: line, width: contentWidth, lines: 1)
            items.append(.text(line, CGRect(x: Metrics.sideInset, y: y, width: contentWidth, height: lineSize.height)))
            y += lineSize.height + Metrics.authorGap
        }

        for (index, block) in row.blocks.enumerated() {
            if index > 0 {
                y += Metrics.contentGap
            }
            switch block.type {
            case "text":
                let text = attributedText(block.runs ?? [])
                let textHeight = size(of: text, width: contentWidth, lines: 0).height
                items.append(.text(text, CGRect(x: Metrics.sideInset, y: y, width: contentWidth, height: textHeight)))
                y += textHeight
            case "code":
                let innerWidth = contentWidth - Metrics.codePadding * 2
                let text = NSAttributedString(
                    string: block.text ?? "",
                    attributes: textAttributes(
                        font: .monospacedSystemFont(ofSize: 14, weight: .regular),
                        lineHeight: 20,
                        color: theme.text
                    )
                )
                let textHeight = size(of: text, width: innerWidth, lines: 0).height
                let box = CGRect(x: Metrics.sideInset, y: y, width: contentWidth, height: textHeight + Metrics.codePadding * 2)
                items.append(.box(box, fill: theme.secondaryBackground, stroke: nil, radius: Metrics.cornerRadius))
                items.append(.text(text, box.insetBy(dx: Metrics.codePadding, dy: Metrics.codePadding)))
                y = box.maxY
            default:
                let innerWidth = contentWidth - Metrics.placeholderPadding * 2
                let text = NSAttributedString(
                    string: block.label ?? "",
                    attributes: textAttributes(
                        font: .italicSystemFont(ofSize: 14),
                        lineHeight: 20,
                        color: theme.secondaryText
                    )
                )
                let textHeight = size(of: text, width: innerWidth, lines: 1).height
                let box = CGRect(x: Metrics.sideInset, y: y, width: contentWidth, height: textHeight + Metrics.placeholderPadding * 2)
                items.append(.box(box, fill: nil, stroke: theme.border, radius: Metrics.cornerRadius))
                items.append(.text(text, box.insetBy(dx: Metrics.placeholderPadding, dy: Metrics.placeholderPadding)))
                y = box.maxY
            }
        }

        return MessageRowLayout(height: snap(y + Metrics.rowVerticalPadding), items: items)
    }

    private func attributedText(_ runs: [MessageRow.Run]) -> NSAttributedString {
        let result = NSMutableAttributedString()
        for run in runs {
            var traits: UIFontDescriptor.SymbolicTraits = []
            if run.bold == true { traits.insert(.traitBold) }
            if run.italic == true { traits.insert(.traitItalic) }
            var font: UIFont = run.code == true
                ? .monospacedSystemFont(ofSize: 15, weight: .regular)
                : .systemFont(ofSize: 17)
            if !traits.isEmpty, let descriptor = font.fontDescriptor.withSymbolicTraits(traits) {
                font = UIFont(descriptor: descriptor, size: font.pointSize)
            }
            var attributes = textAttributes(font: font, lineHeight: 24, color: theme.text)
            if run.strike == true {
                attributes[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
            }
            if run.code == true {
                attributes[.backgroundColor] = theme.secondaryBackground
            }
            if run.link != nil {
                attributes[.foregroundColor] = theme.link
                attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue
            }
            if run.mention != nil {
                attributes[.foregroundColor] = theme.positive
                if run.bold != true, let descriptor = font.fontDescriptor.withSymbolicTraits(.traitBold) {
                    attributes[.font] = UIFont(descriptor: descriptor, size: font.pointSize)
                }
            }
            result.append(NSAttributedString(string: run.text, attributes: attributes))
        }
        return result
    }

    private func textAttributes(font: UIFont, lineHeight: CGFloat, color: UIColor) -> [NSAttributedString.Key: Any] {
        let paragraph = NSMutableParagraphStyle()
        paragraph.minimumLineHeight = lineHeight
        paragraph.maximumLineHeight = lineHeight
        paragraph.lineBreakMode = .byWordWrapping
        return [
            .font: font,
            .foregroundColor: color,
            .paragraphStyle: paragraph,
            // Centres the glyphs in the fixed line height, as React Native does.
            .baselineOffset: (lineHeight - font.lineHeight) / 4,
        ]
    }

    private func size(of text: NSAttributedString, width: CGFloat, lines: Int) -> CGSize {
        guard text.length > 0, width > 0 else { return .zero }
        let rect: CGRect
        if lines == 1 {
            rect = text.boundingRect(
                with: CGSize(width: CGFloat.greatestFiniteMagnitude, height: .greatestFiniteMagnitude),
                options: [.usesLineFragmentOrigin],
                context: nil
            )
            return CGSize(width: min(ceilToPixel(rect.width), width), height: ceilToPixel(rect.height))
        }
        rect = text.boundingRect(
            with: CGSize(width: width, height: .greatestFiniteMagnitude),
            options: [.usesLineFragmentOrigin],
            context: nil
        )
        return CGSize(width: ceilToPixel(rect.width), height: ceilToPixel(rect.height))
    }

    private func ceilToPixel(_ value: CGFloat) -> CGFloat {
        ceil(value * scale) / scale
    }

    private func snap(_ value: CGFloat) -> CGFloat {
        (value * scale).rounded() / scale
    }
}

/// Draws a row's items. One draw call per row keeps scrolling cheap.
final class MessageRowView: UIView {
    var rowLayout: MessageRowLayout? {
        didSet { setNeedsDisplay() }
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isOpaque = true
        contentMode = .redraw
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func draw(_ rect: CGRect) {
        guard let rowLayout, let context = UIGraphicsGetCurrentContext() else { return }
        for item in rowLayout.items {
            switch item {
            case let .box(frame, fill, stroke, radius):
                guard frame.intersects(rect) else { continue }
                let path = UIBezierPath(roundedRect: frame.insetBy(dx: 0.5, dy: 0.5), cornerRadius: radius)
                if let fill {
                    context.setFillColor(fill.cgColor)
                    path.fill()
                }
                if let stroke {
                    context.setStrokeColor(stroke.cgColor)
                    path.lineWidth = 1
                    path.stroke()
                }
            case let .text(text, frame):
                guard frame.intersects(rect) else { continue }
                text.draw(with: frame, options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine], context: nil)
            }
        }
    }
}
