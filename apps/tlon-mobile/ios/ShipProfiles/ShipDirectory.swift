import Foundation

/// A Cookie header is valid for one origin, including the port. A system
/// cookie jar cannot express this for two ships behind the same hostname.
struct ShipCredential: Equatable {
    let origin: URL
    let cookie: String

    init?(ship: String, url: String, cookie: String) {
        let name = "urbauth-~\(ship)="
        let pair = String(cookie.prefix { $0 != ";" })
        guard let origin = URL(string: url),
              ["http", "https"].contains(origin.scheme?.lowercased()),
              let host = origin.host, !host.isEmpty, origin.user == nil, origin.password == nil,
              pair.hasPrefix(name), pair.count > name.count,
              pair.utf8.allSatisfy({ (33...126).contains($0) && $0 != 44 })
        else { return nil }
        self.origin = origin
        self.cookie = pair
    }

    func header(for url: URL) -> String? {
        func port(_ url: URL) -> Int { url.port ?? (url.scheme?.lowercased() == "https" ? 443 : 80) }
        guard origin.scheme?.lowercased() == url.scheme?.lowercased(),
              origin.host?.lowercased() == url.host?.lowercased(),
              port(origin) == port(url), url.user == nil, url.password == nil,
              url.path != "/~/login"
        else { return nil }
        return cookie
    }
}

/// The Keychain stores this entire value in one item. Never expose its
/// encoding through the bridge. Only the active session and snapshot leave it.
struct ShipDirectory: Codable {
    enum Failure: Error { case invalidLogin, invalidSelection, retired }
    enum Kind: String, Codable { case hosted, selfHosted = "self" }

    struct Profile: Codable {
        let id: String
        let ship: String
        let authType: Kind
        var session: String?
        var checked: Int64
        var count: Int?
        var hasActivity = false

        var credential: ShipCredential? {
            guard let session, let info = try? ShipDirectory.parse(session),
                  let url = info["shipUrl"] as? String, let cookie = info["authCookie"] as? String
            else { return nil }
            return ShipCredential(ship: ship, url: url, cookie: cookie)
        }
    }

    static let original = "legacy"
    private(set) var active = original
    private(set) var profiles = [Profile]()
    private(set) var adding: Kind?
    private(set) var returnTo: String?
    private(set) var separateAlerts = false
    private(set) var registered: String?
    var retired = [String]()

    var selected: Profile? { profiles.first { $0.id == active } }
    var owner: String? { (profiles.first { $0.authType == .hosted } ?? profiles.first)?.id }
    var pushRegistered: Bool { owner != nil && registered == owner }

    private static func parse(_ raw: String) throws -> [String: Any] {
        guard let info = try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any]
        else { throw Failure.invalidLogin }
        return info
    }

    func snapshot(switched: Bool) throws -> String {
        var snapshot: [String: Any] = [
            "active": active, "switched": switched, "separateAlerts": separateAlerts,
            "pushRegistered": pushRegistered,
            "profiles": profiles.map { p -> [String: Any] in
                ["id": p.id, "ship": p.ship, "authType": p.authType.rawValue, "hasActivity": p.hasActivity]
            }
        ]
        snapshot["adding"] = adding?.rawValue
        snapshot["returnTo"] = returnTo
        snapshot["owner"] = owner
        return String(decoding: try JSONSerialization.data(withJSONObject: snapshot), as: UTF8.self)
    }

    mutating func save(_ raw: String, now: Int64) throws {
        let index = profiles.firstIndex { $0.id == active }
        if raw == "null" {
            // A paused hosted ship must keep its slot until explicit removal.
            if let index { profiles[index].session = nil }
            return
        }
        let info = try Self.parse(raw)
        guard let name = info["ship"] as? String, let url = info["shipUrl"] as? String,
              let value = info["authType"] as? String, let kind = Kind(rawValue: value)
        else { throw Failure.invalidLogin }
        let ship = name.hasPrefix("~") ? String(name.dropFirst()) : name
        guard !ship.isEmpty, ship.utf8.allSatisfy({ (97...122).contains($0) || $0 == 45 }) else {
            throw Failure.invalidLogin
        }
        if let rawCookie = info["authCookie"], !(rawCookie is NSNull) {
            guard let cookie = rawCookie as? String,
                  ShipCredential(ship: ship, url: url, cookie: cookie) != nil
            else { throw Failure.invalidLogin }
        }
        if let index {
            guard profiles[index].ship == ship, profiles[index].authType == kind
            else { throw Failure.invalidLogin }
            profiles[index].session = raw
        } else {
            guard adding == nil || adding == kind,
                  !profiles.contains(where: { $0.ship == ship || (kind == .hosted && $0.authType == .hosted) })
            else { throw Failure.invalidLogin }
            profiles.append(Profile(id: active, ship: ship, authType: kind, session: raw, checked: now))
            adding = nil
            returnTo = nil
            if registered != owner { registered = nil }
        }
    }

    mutating func refresh(ship: String, url: String, cookie: String) throws {
        guard let session = selected?.session else { throw Failure.invalidLogin }
        var info = try Self.parse(session)
        guard info["ship"] as? String == ship, info["shipUrl"] as? String == url
        else { throw Failure.invalidLogin }
        info["authCookie"] = cookie
        try save(String(decoding: JSONSerialization.data(withJSONObject: info), as: UTF8.self), now: 0)
    }

    mutating func select(target: String, adding kind: String?, remove: Bool, now: Int64) throws {
        let previous = active
        let index = profiles.firstIndex { $0.id == previous }
        let next: String
        if let kind {
            guard !remove, index != nil, let type = Kind(rawValue: kind),
                  type != .hosted || !profiles.contains(where: { $0.authType == .hosted })
            else { throw Failure.invalidSelection }
            adding = type
            returnTo = previous
            next = UUID().uuidString.lowercased()
        } else {
            if remove && !profiles.contains(where: { $0.id != previous }) {
                next = UUID().uuidString.lowercased()
            } else {
                guard target != previous, profiles.contains(where: { $0.id == target }),
                      adding == nil || remove
                else { throw Failure.invalidSelection }
                next = target
            }
            adding = nil
            returnTo = nil
        }
        if remove {
            if let index { profiles.remove(at: index) }
            retired.append(previous)
            if registered == previous { registered = nil }
        } else if let index {
            profiles[index].checked = now
            profiles[index].count = nil
        }
        if let nextIndex = profiles.firstIndex(where: { $0.id == next }) {
            profiles[nextIndex].hasActivity = false
        }
        // Unaddressed pushes can outlive a switch, cancellation or logout.
        separateAlerts = true
        active = next
    }

    mutating func noteRegistration() {
        if active == owner { registered = active }
    }

    func shouldCheck(_ profile: Profile, background: Bool) -> Bool {
        profiles.count > 1 && profile.authType == .selfHosted && profile.session != nil &&
            profile.id != registered && (background || profile.id != active)
    }

    mutating func record(id: String, credential: ShipCredential, background: Bool,
                         newest: Int64, count: Int) -> Bool? {
        guard let index = profiles.firstIndex(where: { $0.id == id }),
              shouldCheck(profiles[index], background: background),
              profiles[index].credential == credential else { return nil }
        let old = profiles[index]
        let alert = count > 0 && newest > old.checked && count > (old.count ?? -1)
        profiles[index].checked = max(old.checked, newest)
        profiles[index].count = count
        guard alert || count == 0 else { return nil }
        profiles[index].hasActivity = alert
        return alert
    }
}
