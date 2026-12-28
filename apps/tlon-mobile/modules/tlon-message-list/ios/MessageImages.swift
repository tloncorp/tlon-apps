import SDWebImage
import UIKit

/// What laying out a row needs to know about its images.
protocol MessageImageFacts: AnyObject {
    func hasFailed(_ src: String) -> Bool
    /// The image's size in pixels, once it has loaded.
    func pixelSize(_ src: String) -> CGSize?
    /// The facts as they stand now, for measuring rows off the main thread.
    func frozen() -> MessageImageFacts
}

/// Images in messages: loaded when a row that shows one is drawn, decoded off
/// the main thread, and kept with their pixel sizes. A post that did not give
/// an image's size gets it from here once the image has loaded.
final class MessageImageStore: MessageImageFacts {
    /// Called on the main thread when an image arrives or fails. `sizeWasUnknown` is true
    /// when rows laid out before it arrived guessed its size.
    var onLoad: ((_ src: String, _ sizeWasUnknown: Bool) -> Void)?
    /// Called on the main thread when an image fails to load.
    var onFail: ((_ src: String) -> Void)?
    /// Called on the main thread when an image that had failed loads.
    var onRecover: ((_ src: String) -> Void)?

    /// Decoded images, let go under memory pressure or past the limit and
    /// loaded again when a row needs one (the URL cache usually has it).
    private let images: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.totalCostLimit = 200 * 1024 * 1024
        return cache
    }()
    private var sizes: [String: CGSize] = [:]
    private var loading: Set<String> = []
    private var failed: Set<String> = []
    /// When each failed image last failed, so it is tried again only after a
    /// while, and never by a draw.
    private var failedAt: [String: CFTimeInterval] = [:]
    private static let retryInterval: CFTimeInterval = 15
    /// The image to show until another loads, by the other's source.
    private var standIns: [String: String] = [:]
    /// Sources whose size a layout asked for before it was known.
    private var sizeRequested: Set<String> = []

    /// The image, or nil while it loads; asking starts the load.
    func image(_ src: String) -> UIImage? {
        if let image = images.object(forKey: src as NSString) { return image }
        load(src)
        return nil
    }

    /// A message's images have changed, as a sent photo's do when its uploaded
    /// copy takes the place of the one on the phone.
    func replace(_ before: [String], with now: [String]) {
        guard before.count == now.count else { return }
        for (old, new) in zip(before, now) where old != new {
            standIns[new] = old
        }
    }

    /// The image that shows until this one can.
    func standIn(for src: String) -> String? {
        standIns[src]
    }

    /// The image could not be loaded; what it covers shows instead.
    func hasFailed(_ src: String) -> Bool {
        failed.contains(src)
    }

    /// The image's size in pixels, once it has loaded.
    func pixelSize(_ src: String) -> CGSize? {
        if let size = sizes[src] { return size }
        sizeRequested.insert(src)
        return nil
    }

    func frozen() -> MessageImageFacts {
        FrozenImageFacts(failed: failed, sizes: sizes)
    }

    /// Tries failed images again when their row comes into view or the app
    /// returns, as a remounted image would. It keeps its fallback until it
    /// loads.
    func retryFailed(_ srcs: [String]) {
        let now = CACurrentMediaTime()
        for src in srcs where failed.contains(src) {
            guard now - (failedAt[src] ?? 0) >= Self.retryInterval else { continue }
            load(src, retry: true)
        }
    }

    private func load(_ src: String, retry: Bool = false) {
        guard !loading.contains(src), retry || !failed.contains(src), let url = URL(string: src) else { return }
        loading.insert(src)
        // Through the cache expo-image keeps, keyed by the URL, so the media
        // viewer has the image a row shows as it grows out of it. The image
        // arrives decoded; a memory hit answers at once, so it is handled on
        // the next turn, never inside the draw that asked for it.
        // SDWebImage refuses a URL that failed unless told to try it again.
        SDWebImageManager.shared.loadImage(with: url, options: retry ? [.retryFailed] : [], progress: nil) {
            [weak self] prepared, _, _, _, finished, _ in
            guard finished else { return }
            DispatchQueue.main.async {
                guard let self else { return }
                self.loading.remove(src)
                guard let prepared else {
                    self.failedAt[src] = CACurrentMediaTime()
                    self.sizeRequested.remove(src)
                    if self.failed.insert(src).inserted {
                        self.onFail?(src)
                    }
                    return
                }
                let frames = max(1, prepared.images?.count ?? 1)
                let cost = Int(prepared.size.width * prepared.scale * prepared.size.height * prepared.scale * 4) * frames
                self.images.setObject(prepared, forKey: src as NSString, cost: cost)
                self.sizes[src] = CGSize(
                    width: prepared.size.width * prepared.scale,
                    height: prepared.size.height * prepared.scale
                )
                let wasUnknown = self.sizeRequested.remove(src) != nil
                self.failedAt.removeValue(forKey: src)
                if self.failed.remove(src) != nil {
                    self.onRecover?(src)
                } else {
                    self.onLoad?(src, wasUnknown)
                }
            }
        }
    }
}

private final class FrozenImageFacts: MessageImageFacts {
    let failed: Set<String>
    let sizes: [String: CGSize]

    init(failed: Set<String>, sizes: [String: CGSize]) {
        self.failed = failed
        self.sizes = sizes
    }

    func hasFailed(_ src: String) -> Bool { failed.contains(src) }
    func pixelSize(_ src: String) -> CGSize? { sizes[src] }
    func frozen() -> MessageImageFacts { self }
}
