import Foundation
import React
internal import Expo

enum ShipCookies {
    @MainActor
    static func configure() {
        // Expo also reads HTTPCookieStorage.shared directly for .include
        // requests. Remove credentials left by the single-login client before
        // starting React. JS supplies one checked header for each ship request.
        clearAuth(in: .shared)
        ExpoFetchCustomExtension.setCustomURLSessionConfigurationProvider { configuration() }
        RCTSetCustomNSURLSessionConfigurationProvider { configuration() }
    }

    private static func configuration() -> URLSessionConfiguration {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.urlCache = nil
        return config
    }

    private static func clearAuth(in jar: HTTPCookieStorage) {
        for cookie in jar.cookies ?? [] where cookie.name.hasPrefix("urbauth-") || cookie.name == "SolarisSession" {
            jar.deleteCookie(cookie)
        }
    }

    /// Keep the existing rich-preview service for the original single
    /// login. Never copy the Hosting session or a secondary ship to it.
    static func updateExtension(_ directory: ShipDirectory) {
        let jar = HTTPCookieStorage.forDefaultAppGroup()
        clearAuth(in: jar)
        guard !directory.separateAlerts, !ShipAlertRouting.separate,
              let profile = directory.selected, let login = profile.credential else {
            try? LoginStore().delete()
            return
        }
        let pair = login.cookie.split(separator: "=", maxSplits: 1)
        var properties: [HTTPCookiePropertyKey: Any] = [
            .name: String(pair[0]), .value: String(pair[1]), .originURL: login.origin,
            .path: "/", .expires: Date.distantFuture
        ]
        if login.origin.scheme?.lowercased() == "https" { properties[.secure] = "TRUE" }
        if let cookie = HTTPCookie(properties: properties) {
            jar.setCookie(cookie)
            try? LoginStore().save(Login(shipName: profile.ship, shipUrl: login.origin.absoluteString))
        }
    }
}
