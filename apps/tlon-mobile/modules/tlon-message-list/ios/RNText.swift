import UIKit

/// Text measured and drawn the way React Native's iOS text layout manager
/// (RCTTextLayoutManager, RCTAttributedTextUtils, RCTFontUtils) does it, so a
/// native row puts every glyph where the React row would.
extension NSAttributedString.Key {
    /// What pressing this text opens, as "<kind><US><value>" (NativeRowPress).
    static let tlonPress = NSAttributedString.Key("TlonPress")
}

final class RNText {
    /// The measured size, rounded up to the pixel grid as React Native rounds
    /// text measurements.
    let size: CGSize

    private let storage: NSTextStorage
    /// The text as VoiceOver reads it.
    var string: String { storage.string }
    private let layoutManager: NSLayoutManager
    private let container: NSTextContainer

    init(
        _ text: NSAttributedString,
        maxWidth: CGFloat,
        maxLines: Int = 0,
        truncation: NSLineBreakMode = .byTruncatingTail,
        scale: CGFloat
    ) {
        let storage = NSTextStorage(attributedString: text)
        RNText.applyBaselineOffset(storage)
        let container = NSTextContainer(size: CGSize(width: maxWidth, height: .greatestFiniteMagnitude))
        container.lineFragmentPadding = 0
        container.lineBreakMode = maxLines > 0 ? truncation : .byClipping
        container.maximumNumberOfLines = maxLines
        let layoutManager = NSLayoutManager()
        layoutManager.usesFontLeading = false
        layoutManager.addTextContainer(container)
        storage.addLayoutManager(layoutManager)
        layoutManager.ensureLayout(for: container)

        // RCTTextLayoutManager _measureTextStorage.
        let glyphRange = layoutManager.glyphRange(for: container)
        let string = storage.string as NSString
        var textDidWrap = false
        var linesEnumerated = 0
        var enumeratedLinesHeight: CGFloat = 0
        layoutManager.enumerateLineFragments(forGlyphRange: glyphRange) { _, usedRect, _, lineGlyphRange, stop in
            let range = layoutManager.characterRange(forGlyphRange: lineGlyphRange, actualGlyphRange: nil)
            let lastCharacterIndex = range.location + range.length - 1
            let endsWithNewLine = string.character(at: lastCharacterIndex) == 0x0A
            if !endsWithNewLine, string.length > lastCharacterIndex + 1 {
                textDidWrap = true
            }
            if linesEnumerated < maxLines {
                enumeratedLinesHeight = usedRect.origin.y + usedRect.size.height
            }
            linesEnumerated += 1
            if textDidWrap, maxLines == 0 || linesEnumerated >= maxLines {
                stop.pointee = true
            }
        }
        var size = layoutManager.usedRect(for: container).size
        if textDidWrap {
            size.width = container.size.width
        }
        if maxLines != 0 {
            if linesEnumerated < maxLines {
                enumeratedLinesHeight += layoutManager.extraLineFragmentUsedRect.size.height
            }
            size.height = enumeratedLinesHeight
        }
        self.size = CGSize(
            width: ceil((size.width + 0.001) * scale) / scale,
            height: ceil((size.height + 0.001) * scale) / scale
        )
        self.storage = storage
        self.layoutManager = layoutManager
        self.container = container
    }

    /// The press id (`.tlonPress`) of the character under `point`, in the
    /// text's own coordinates, if the point is on its glyphs.
    func press(at point: CGPoint) -> String? {
        var fraction: CGFloat = 0
        let glyph = layoutManager.glyphIndex(for: point, in: container, fractionOfDistanceThroughGlyph: &fraction)
        guard glyph < layoutManager.numberOfGlyphs else { return nil }
        let bounds = layoutManager.boundingRect(forGlyphRange: NSRange(location: glyph, length: 1), in: container)
        guard bounds.contains(point) else { return nil }
        let character = layoutManager.characterIndexForGlyph(at: glyph)
        guard character < storage.length else { return nil }
        return storage.attribute(.tlonPress, at: character, effectiveRange: nil) as? String
    }

    /// Draws as RCTTextLayoutManager drawAttributedString does, at the origin of
    /// the text's frame.
    func draw(at origin: CGPoint) {
        let glyphRange = layoutManager.glyphRange(for: container)
        layoutManager.drawBackground(forGlyphRange: glyphRange, at: origin)
        layoutManager.drawGlyphs(forGlyphRange: glyphRange, at: origin)
    }

    /// RCTApplyBaselineOffset: centres the glyphs in the line height, using the
    /// tallest line height and the tallest font in the whole string.
    private static func applyBaselineOffset(_ text: NSMutableAttributedString) {
        let range = NSRange(location: 0, length: text.length)
        var maximumLineHeight: CGFloat = 0
        text.enumerateAttribute(.paragraphStyle, in: range) { value, _, _ in
            if let style = value as? NSParagraphStyle {
                maximumLineHeight = max(style.maximumLineHeight, maximumLineHeight)
            }
        }
        guard maximumLineHeight > 0 else { return }
        var maximumFontLineHeight: CGFloat = 0
        text.enumerateAttribute(.font, in: range) { value, _, _ in
            if let font = value as? UIFont {
                maximumFontLineHeight = max(font.lineHeight, maximumFontLineHeight)
            }
        }
        guard maximumLineHeight >= maximumFontLineHeight else { return }
        text.addAttribute(.baselineOffset, value: (maximumLineHeight - maximumFontLineHeight) / 2, range: range)
    }
}

// MARK: - Attributes

extension MessageListStyle.TextStyle {
    var weight: UIFont.Weight {
        RNFont.weight(fontWeight)
    }

    /// The attributes React Native gives a fragment in this style
    /// (RCTNSTextAttributesFromTextAttributes).
    func attributes(
        color: UIColor,
        weight overrideWeight: UIFont.Weight? = nil,
        italic: Bool = false
    ) -> [NSAttributedString.Key: Any] {
        // Text grows with Dynamic Type as React Native's does: its size and
        // line height, but not its letter spacing or the trims around it.
        let scale = RNFont.fontScale
        let paragraph = NSMutableParagraphStyle()
        paragraph.minimumLineHeight = lineHeight * scale
        paragraph.maximumLineHeight = lineHeight * scale
        return [
            .font: RNFont.font(family: fontFamily, size: fontSize * scale, weight: overrideWeight ?? weight, italic: italic),
            .foregroundColor: color,
            .kern: letterSpacing,
            .paragraphStyle: paragraph,
        ]
    }
}

enum RNFont {
    /// React Native's font scale (PixelRatio.getFontScale), from the text size
    /// the reader chose in Settings.
    /// Rows are measured off the main thread too, so the scale and the font
    /// cache are read and written under a lock.
    static var fontScale: CGFloat {
        get { lock.withLock { scale } }
        set { lock.withLock { scale = newValue } }
    }

    private static let lock = NSLock()
    private static var scale: CGFloat = 1
    private static var cache: [String: UIFont] = [:]
    private static let defaultFamily = UIFont.systemFont(ofSize: 14).familyName

    static func weight(_ value: String) -> UIFont.Weight {
        switch value {
        case "100": .ultraLight
        case "200": .thin
        case "300": .light
        case "500": .medium
        case "600": .semibold
        case "700", "bold": .bold
        case "800": .heavy
        case "900": .black
        default: .regular
        }
    }

    /// RCTFontWithFontProperties, for the families the rows use.
    static func font(family: String?, size: CGFloat, weight: UIFont.Weight, italic: Bool) -> UIFont {
        let key = "\(family ?? "")/\(size)/\(weight.rawValue)/\(italic)"
        if let font = lock.withLock({ cache[key] }) { return font }
        let family = family ?? defaultFamily
        var font: UIFont?
        if family == defaultFamily {
            font = defaultFont(size: size, weight: weight, italic: italic)
        } else {
            var names = UIFont.fontNames(forFamilyName: family)
            var targetWeight = weight
            if names.isEmpty {
                // The app maps System-Monospaced and friends to system designs
                // in UIFont+SystemDesign.m, through fontWithName:size:.
                if let named = UIFont(name: family, size: size) {
                    font = named
                    names = UIFont.fontNames(forFamilyName: named.familyName)
                    targetWeight = targetWeight != .regular ? targetWeight : fontWeight(of: named)
                } else {
                    font = defaultFont(size: size, weight: weight, italic: italic)
                }
            }
            if !names.isEmpty {
                var closestWeight = CGFloat.infinity
                for name in names {
                    guard let match = UIFont(name: name, size: size) else { continue }
                    guard match.fontDescriptor.symbolicTraits.contains(.traitItalic) == italic else { continue }
                    let difference = abs(fontWeight(of: match).rawValue - targetWeight.rawValue)
                    if difference < abs(closestWeight - targetWeight.rawValue) {
                        font = match
                        closestWeight = fontWeight(of: match).rawValue
                    }
                }
                if font == nil {
                    font = UIFont(name: names[0], size: size)
                }
            }
        }
        let result = font ?? .systemFont(ofSize: size, weight: weight)
        lock.withLock { cache[key] = result }
        return result
    }

    private static func defaultFont(size: CGFloat, weight: UIFont.Weight, italic: Bool) -> UIFont {
        let font = UIFont.systemFont(ofSize: size, weight: weight)
        guard italic,
              let descriptor = font.fontDescriptor.withSymbolicTraits(font.fontDescriptor.symbolicTraits.union(.traitItalic))
        else { return font }
        return UIFont(descriptor: descriptor, size: size)
    }

    private static func fontWeight(of font: UIFont) -> UIFont.Weight {
        let traits = font.fontDescriptor.object(forKey: .traits) as? [UIFontDescriptor.TraitKey: Any]
        let value = traits?[.weight] as? CGFloat ?? 0
        return UIFont.Weight(value)
    }
}
