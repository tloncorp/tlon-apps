import ExpoModulesCore
import SDWebImage
import UIKit

/// Authors' avatars as ContactAvatar draws them at size $2xl: the author's
/// image when there is one and it loads, otherwise their sigil on their colour.
final class MessageAvatarStore {
    /// Called on the main thread when an image arrives, to redraw rows.
    var onChange: (() -> Void)?

    private var avatars: [String: MessageAvatar] = [:]
    private var backgrounds: [String: UIColor] = [:]
    private var sigils: [String: UIImage] = [:]
    private var images: [String: UIImage] = [:]
    private var failed: Set<String> = []
    private var loading: Set<String> = []
    private let scale = UIScreen.main.scale

    var placeholderColor: UIColor = .secondarySystemBackground

    func setJson(_ json: String) {
        do {
            let decoded = try JSONDecoder().decode([String: MessageAvatar].self, from: Data(json.utf8))
            for (id, avatar) in decoded where avatars[id].map({ $0 != avatar }) ?? true {
                backgrounds[id] = nil
                sigils[id] = nil
                sigils["\(id):small"] = nil
            }
            avatars = decoded
        } catch {
            log.error("TlonMessageList: could not decode avatars: \(error)")
        }
    }

    struct Look {
        let background: UIColor?
        let image: UIImage?
        let sigil: UIImage?
    }

    /// What to show for an author: their image once it loads (the secondary
    /// background until then), otherwise their sigil on their colour.
    func look(for id: String, small: Bool) -> Look? {
        guard let avatar = avatars[id] else { return nil }
        if let url = avatar.image, !failed.contains(url) {
            if let image = images[url] ?? cached(url) {
                return Look(background: nil, image: image, sigil: nil)
            }
            load(url)
            return Look(background: placeholderColor, image: nil, sigil: nil)
        }
        let background = backgrounds[id] ?? UIColor(cssString: avatar.background) ?? .black
        backgrounds[id] = background
        let cacheKey = small ? "\(id):small" : id
        var sigil = sigils[cacheKey]
        if sigil == nil, let svg = small ? avatar.smallSigil : avatar.sigil {
            sigil = SigilSVG.render(svg, scale: scale)
            sigils[cacheKey] = sigil
        }
        return Look(background: background, image: nil, sigil: sigil)
    }

    /// An image another chat has already loaded, so opening this one draws it
    /// at once.
    private func cached(_ url: String) -> UIImage? {
        guard let key = SDWebImageManager.shared.cacheKey(for: URL(string: url)),
              let image = SDImageCache.shared.imageFromMemoryCache(forKey: key)
        else { return nil }
        return keep(image, for: url)
    }

    /// The image, or its first frame if it moves: rows draw avatars still.
    @discardableResult
    private func keep(_ image: UIImage, for url: String) -> UIImage {
        let still = image.images?.first ?? image
        images[url] = still
        return still
    }

    /// Through the cache expo-image keeps, as MessageImageStore loads. The
    /// image arrives decoded, so no row decodes it on the main thread. Told to
    /// retry because SDWebImage otherwise refuses a URL that failed in an
    /// earlier list.
    private func load(_ url: String) {
        guard !loading.contains(url), let address = URL(string: url) else { return }
        loading.insert(url)
        SDWebImageManager.shared.loadImage(with: address, options: [.retryFailed], progress: nil) {
            [weak self] image, _, _, _, finished, _ in
            guard finished else { return }
            DispatchQueue.main.async {
                guard let self else { return }
                self.loading.remove(url)
                if let image {
                    self.keep(image, for: url)
                } else {
                    self.failed.insert(url)
                }
                self.onChange?()
            }
        }
    }
}

/// Draws the SVG that sigil-js produces: `rect`, `circle`, `line` and `path`
/// (absolute M, L, H, V, C, Z), with fills, strokes, line caps and `matrix`,
/// `scale` and `translate` transforms.
enum SigilSVG {
    static func render(_ svg: String, scale: CGFloat) -> UIImage? {
        let parser = Parser()
        let xml = XMLParser(data: Data(svg.utf8))
        xml.delegate = parser
        guard xml.parse(), parser.size.width > 0 else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        format.opaque = false
        return UIGraphicsImageRenderer(size: parser.size, format: format).image { context in
            for shape in parser.shapes {
                shape.draw(in: context.cgContext)
            }
        }
    }

    private struct Shape {
        let path: CGPath
        let fill: UIColor?
        let evenOdd: Bool
        let stroke: UIColor?
        let strokeWidth: CGFloat
        let lineCap: CGLineCap

        func draw(in context: CGContext) {
            if let fill {
                context.addPath(path)
                context.setFillColor(fill.cgColor)
                context.fillPath(using: evenOdd ? .evenOdd : .winding)
            }
            if let stroke, strokeWidth > 0 {
                context.addPath(path)
                context.setStrokeColor(stroke.cgColor)
                context.setLineWidth(strokeWidth)
                context.setLineCap(lineCap)
                context.strokePath()
            }
        }
    }

    private final class Parser: NSObject, XMLParserDelegate {
        var size: CGSize = .zero
        var shapes: [Shape] = []
        private var transforms: [CGAffineTransform] = [.identity]

        func parser(
            _: XMLParser,
            didStartElement name: String,
            namespaceURI _: String?,
            qualifiedName _: String?,
            attributes: [String: String] = [:]
        ) {
            let number = { (key: String) in CGFloat(Double(attributes[key] ?? "") ?? 0) }
            var transform = transforms.last ?? .identity
            if let value = attributes["transform"] {
                transform = SigilSVG.transform(value).concatenating(transform)
            }
            transforms.append(transform)

            let path = CGMutablePath()
            switch name {
            case "svg":
                size = CGSize(width: number("width"), height: number("height"))
                let viewBox = (attributes["viewBox"] ?? attributes["viewbox"])?
                    .split(whereSeparator: { $0 == " " || $0 == "," })
                    .compactMap { Double($0) }
                if let viewBox, viewBox.count == 4, viewBox[2] > 0, viewBox[3] > 0 {
                    transforms[transforms.count - 1] = CGAffineTransform(translationX: -viewBox[0], y: -viewBox[1])
                        .scaledBy(x: size.width / viewBox[2], y: size.height / viewBox[3])
                }
                return
            case "rect":
                path.addRect(CGRect(x: number("x"), y: number("y"), width: number("width"), height: number("height")))
            case "circle":
                let r = number("r")
                path.addEllipse(in: CGRect(x: number("cx") - r, y: number("cy") - r, width: r * 2, height: r * 2))
            case "line":
                path.move(to: CGPoint(x: number("x1"), y: number("y1")))
                path.addLine(to: CGPoint(x: number("x2"), y: number("y2")))
            case "path":
                SigilSVG.addPathData(attributes["d"] ?? "", to: path)
            default:
                return
            }
            let fillValue = attributes["fill"] ?? "black"
            let strokeValue = attributes["stroke"] ?? "none"
            let lineCap: CGLineCap = switch attributes["stroke-linecap"] {
            case "round": .round
            case "square": .square
            default: .butt
            }
            // A stroke's width scales with the shape; read it off the transform.
            let strokeScale = sqrt(abs(transform.a * transform.d - transform.b * transform.c))
            shapes.append(Shape(
                path: path.copy(using: &transform) ?? path,
                fill: fillValue == "none" ? nil : UIColor(cssString: fillValue),
                evenOdd: attributes["fill-rule"] == "evenodd",
                stroke: strokeValue == "none" ? nil : UIColor(cssString: strokeValue),
                strokeWidth: number("stroke-width") * strokeScale,
                lineCap: lineCap
            ))
        }

        func parser(_: XMLParser, didEndElement _: String, namespaceURI _: String?, qualifiedName _: String?) {
            if transforms.count > 1 {
                transforms.removeLast()
            }
        }
    }

    static func transform(_ value: String) -> CGAffineTransform {
        var result = CGAffineTransform.identity
        let scanner = value.replacingOccurrences(of: ",", with: " ")
        var rest = Substring(scanner)
        while let open = rest.firstIndex(of: "("), let close = rest.firstIndex(of: ")") {
            let name = rest[..<open].trimmingCharacters(in: .whitespaces)
            let values = rest[rest.index(after: open) ..< close].split(separator: " ").compactMap { Double($0) }.map { CGFloat($0) }
            var step = CGAffineTransform.identity
            switch name {
            case "matrix" where values.count == 6:
                step = CGAffineTransform(a: values[0], b: values[1], c: values[2], d: values[3], tx: values[4], ty: values[5])
            case "scale" where !values.isEmpty:
                step = CGAffineTransform(scaleX: values[0], y: values.count > 1 ? values[1] : values[0])
            case "translate" where !values.isEmpty:
                step = CGAffineTransform(translationX: values[0], y: values.count > 1 ? values[1] : 0)
            case "rotate" where !values.isEmpty:
                step = CGAffineTransform(rotationAngle: values[0] * .pi / 180)
            default:
                break
            }
            // Later transforms apply first, as in SVG.
            result = step.concatenating(result)
            rest = rest[rest.index(after: close)...]
        }
        return result
    }

    static func addPathData(_ data: String, to path: CGMutablePath) {
        var tokens: [String] = []
        var current = ""
        let flush = {
            if !current.isEmpty {
                tokens.append(current)
                current = ""
            }
        }
        var previous: Character = " "
        for character in data {
            if character.isLetter, character != "e", character != "E" {
                flush()
                tokens.append(String(character))
            } else if character == " " || character == "," {
                flush()
            } else if character == "-", !current.isEmpty, previous != "e", previous != "E" {
                flush()
                current.append(character)
            } else {
                current.append(character)
            }
            previous = character
        }
        flush()

        var index = 0
        var command: Character = "M"
        var point = CGPoint.zero
        func next() -> CGFloat? {
            guard index < tokens.count, let value = Double(tokens[index]) else { return nil }
            index += 1
            return CGFloat(value)
        }
        while index < tokens.count {
            if let letter = tokens[index].first, letter.isLetter {
                command = letter
                index += 1
            }
            switch command {
            case "M":
                guard let x = next(), let y = next() else { return }
                point = CGPoint(x: x, y: y)
                path.move(to: point)
                command = "L"
            case "L":
                guard let x = next(), let y = next() else { return }
                point = CGPoint(x: x, y: y)
                path.addLine(to: point)
            case "H":
                guard let x = next() else { return }
                point.x = x
                path.addLine(to: point)
            case "V":
                guard let y = next() else { return }
                point.y = y
                path.addLine(to: point)
            case "C":
                guard let x1 = next(), let y1 = next(), let x2 = next(), let y2 = next(), let x = next(), let y = next()
                else { return }
                point = CGPoint(x: x, y: y)
                path.addCurve(to: point, control1: CGPoint(x: x1, y: y1), control2: CGPoint(x: x2, y: y2))
            case "Z", "z":
                path.closeSubpath()
                if index < tokens.count, tokens[index].first?.isLetter == false {
                    command = "L"
                }
            default:
                return
            }
        }
    }
}
