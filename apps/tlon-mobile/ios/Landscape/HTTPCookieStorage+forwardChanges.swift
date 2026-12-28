import Foundation

extension HTTPCookieStorage {
    @objc func forwardChanges(to otherCookieStorage: HTTPCookieStorage) {
        let lock = NSLock()
        var forwarded = Set<HTTPCookie>()

        // Setting a cookie on the other storage posts this same notification, so
        // compare with what was last forwarded, not with what the other storage
        // holds: it may not give back a cookie equal to the one it was given, and
        // each copy would then set off the next.
        let forward = { [weak self] in
            guard let self else { return }
            let current = Set(cookies ?? [])
            let changed = lock.withLock {
                defer { forwarded = current }
                return current.subtracting(forwarded)
            }
            changed.forEach(otherCookieStorage.setCookie)
        }

        forward()
        NotificationCenter.default.addObserver(forName: .NSHTTPCookieManagerCookiesChanged, object: nil, queue: nil) { _ in
            forward()
        }
    }
}
