import Foundation
import UIKit
import UserNotifications

/// A bounded summary check for self-hosted ships without the device's push
/// binding. Never wake a hosted ship or share a session with the active client.
actor ShipActivityChecker {
    static let shared = ShipActivityChecker()
    private var checking = false
    private var lastCheck: TimeInterval = -.infinity
    private var nextTarget = 0

    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask,
                        willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest,
                        completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }

    private static func read(_ path: String, credential: ShipCredential, session: URLSession,
                             limit: Int) async throws -> Data {
        guard path.hasPrefix("/"),
              var components = URLComponents(url: credential.origin, resolvingAgainstBaseURL: false)
        else { throw URLError(.badURL) }
        components.path = "/~/scry/activity" + path + ".json"
        components.query = nil
        components.fragment = nil
        guard let url = components.url, let cookie = credential.header(for: url)
        else { throw URLError(.badURL) }
        var request = URLRequest(url: url)
        request.setValue(cookie, forHTTPHeaderField: "Cookie")
        let (bytes, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200,
              response.expectedContentLength <= limit else { throw URLError(.badServerResponse) }
        var data = Data()
        for try await byte in bytes {
            guard data.count < limit else { throw URLError(.dataLengthExceedsMaximum) }
            data.append(byte)
        }
        return data
    }

    private static func summary(for credential: ShipCredential, notifiedPath: String,
                                allowedPath: String) async throws -> ShipAlertSummary? {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.urlCredentialStorage = nil
        configuration.urlCache = nil
        configuration.timeoutIntervalForResource = 8
        let session = URLSession(configuration: configuration, delegate: NoRedirects(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        return try await withTaskCancellationHandler {
            try Task.checkCancellation()
            let data = try await read(notifiedPath, credential: credential, session: session, limit: 512 * 1024)
            let result = try ShipAlertSummary.parse(data)
            if result.count > 0 {
                // A summary can't establish whether an event passed a narrower filter.
                try Task.checkCancellation()
                let allowed = try await read(allowedPath, credential: credential, session: session, limit: 32)
                guard try JSONDecoder().decode(String.self, from: allowed) == "all" else { return nil }
            }
            return result
        } onCancel: {
            session.invalidateAndCancel()
        }
    }

    func check(store: ShipProfileStore, activation: ShipProfileStore.Activation,
               notifiedPath: String, allowedPath: String) async {
        let now = ProcessInfo.processInfo.systemUptime
        guard !checking, now - lastCheck >= 45, let state = store.read(activation),
              state.profiles.count > 1 else { return }
        checking = true
        defer { checking = false }
        let center = UNUserNotificationCenter.current()
        let permission = await center.notificationSettings().authorizationStatus
        guard permission == .authorized || permission == .provisional || permission == .ephemeral else { return }
        let background = await UIApplication.shared.applicationState != .active
        let targets = state.profiles.filter { state.shouldCheck($0, background: background) }
        guard !targets.isEmpty else { return }
        lastCheck = now
        nextTarget = await ShipAlertBatch.run(count: targets.count, startingAt: nextTarget) { index in
            let profile = targets[index]
            guard store.activation === activation, let credential = profile.credential,
                  let summary = try? await Self.summary(for: credential,
                      notifiedPath: notifiedPath, allowedPath: allowedPath) else { return }
            let background = await UIApplication.shared.applicationState != .active
            guard !Task.isCancelled, let alert = try? store.update(activation, { directory in
                directory.record(id: profile.id, credential: credential, background: background,
                                 newest: summary.newest, count: summary.count)
            }) else { return }
            let id = "ship-activity." + profile.id
            if alert {
                let content = UNMutableNotificationContent()
                content.title = "New activity on ~" + profile.ship
                content.body = "Tap to view your ships"
                content.sound = .default
                content.userInfo = ["shipPicker": true]
                let request = UNNotificationRequest(identifier: id, content: content, trigger: nil)
                try? await center.add(request)
                if store.activation !== activation {
                    center.removeDeliveredNotifications(withIdentifiers: [id])
                }
            } else {
                center.removeDeliveredNotifications(withIdentifiers: [id])
            }
        }
    }
}
