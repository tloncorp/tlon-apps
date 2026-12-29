import Foundation

extension HTTPCookieStorage {
    @objc func forwardChanges(to otherCookieStorage: HTTPCookieStorage) {
        // Cookies change on any thread. Forward on one queue, reading them again each
        // time, so that an older cookie is never written over a newer one.
        let queue = DispatchQueue(label: "io.tlon.cookie-forwarding")
        var forwarded = Set<HTTPCookie>()

        // Setting a cookie on the other storage posts this same notification, so
        // compare with what was last forwarded, not with what the other storage
        // holds: it may not give back a cookie equal to the one it was given, and
        // each copy would then set off the next.
        let forward = { [weak self] in
            guard let self else { return }
            let current = Set(cookies ?? [])
            current.subtracting(forwarded).forEach(otherCookieStorage.setCookie)
            forwarded = current
        }

        NotificationCenter.default.addObserver(forName: .NSHTTPCookieManagerCookiesChanged, object: nil, queue: nil) { _ in
            queue.async { forward() }
        }
        queue.async { forward() }
    }
}
