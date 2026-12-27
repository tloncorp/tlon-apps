import Foundation
import XCTest

final class ShipDirectoryTests: XCTestCase {
    private let first = #"{"ship":"zod","shipUrl":"https://test.local:8443","authType":"self","authCookie":"urbauth-~zod=first; Path=/","needsSplashSequence":false}"#
    private let other = #"{"ship":"~bus","shipUrl":"https://test.local:9443","authType":"self","authCookie":"urbauth-~bus=second"}"#
    private let hosted = #"{"ship":"nec","shipUrl":"https://nec.example","authType":"hosted","authCookie":"urbauth-~nec=third"}"#

    private func decode(_ raw: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])
    }

    func testLockedKeychainCanRetryAndPreservesOneActivationHistory() throws {
        var attempts = 0
        let loader = ShipProfileStore.Loader {
            attempts += 1
            if attempts == 1 { throw CocoaError(.fileReadNoPermission) }
            return ShipProfileStore(ShipDirectory()) { _ in }
        }
        XCTAssertNil(loader.load())
        let store = try XCTUnwrap(loader.load())
        let initial = store.activation
        try store.update(initial) { try $0.save(first, now: 1) }
        try store.update(initial) { try $0.select(target: "", adding: "self", remove: false, now: 2) }
        let next = try XCTUnwrap(loader.load())
        XCTAssertTrue(store === next)
        XCTAssertNil(next.read(initial))
        XCTAssertEqual(attempts, 2)
    }

    func testOriginalLoginAndSafeSnapshot() throws {
        var state = ShipDirectory()
        try state.save(first, now: 1)
        XCTAssertEqual(state.active, "legacy")
        XCTAssertEqual(state.selected?.session, first)
        XCTAssertFalse(state.separateAlerts)
        let snapshot = try state.snapshot(switched: false)
        XCTAssertFalse(snapshot.contains("urbauth"))
        XCTAssertFalse(snapshot.contains("test.local"))
        XCTAssertEqual(try decode(snapshot)["owner"] as? String, "legacy")
        XCTAssertThrowsError(try state.save(other, now: 1))
        XCTAssertThrowsError(try state.save(first.replacingOccurrences(of: "self", with: "hosted"), now: 1))
        XCTAssertThrowsError(try state.save(first.replacingOccurrences(of: "~zod", with: "~bus"), now: 1))
        XCTAssertEqual(state.selected?.session, first)
    }

    func testSwitchRestoresDirectoryAfterRestartAndRejectsSecondHostingLogin() throws {
        var state = ShipDirectory()
        try state.save(first, now: 1)
        state.noteRegistration()
        try state.select(target: "", adding: "self", remove: false, now: 2)
        let second = state.active
        XCTAssertNil(state.selected)
        XCTAssertThrowsError(try state.save(first, now: 2))
        XCTAssertThrowsError(try state.save(hosted, now: 2))
        try state.save(other, now: 3)
        XCTAssertEqual(state.selected?.ship, "bus")
        XCTAssertEqual(state.owner, "legacy")
        XCTAssertTrue(state.pushRegistered)
        try state.select(target: "", adding: "hosted", remove: false, now: 4)
        try state.save(hosted, now: 5)
        let owner = state.active
        XCTAssertEqual(state.owner, owner)
        XCTAssertFalse(state.pushRegistered)
        state.noteRegistration()
        try state.select(target: second, adding: nil, remove: false, now: 6)
        let restored = try JSONDecoder().decode(ShipDirectory.self, from: JSONEncoder().encode(state))
        XCTAssertEqual(restored.owner, owner)
        XCTAssertEqual(restored.selected?.session, other)
        XCTAssertEqual(restored.profiles.count, 3)
        XCTAssertTrue(restored.pushRegistered)
        XCTAssertThrowsError(try state.select(target: "", adding: "hosted", remove: false, now: 7))
        XCTAssertThrowsError(try state.select(target: "bogus", adding: nil, remove: true, now: 8))
        XCTAssertEqual(state.active, second)
        XCTAssertEqual(state.profiles.count, 3)
    }

    func testPauseCancelAndLogoutNeverReuseAProfile() throws {
        var state = ShipDirectory()
        try state.save(hosted, now: 1)
        try state.save("null", now: 2)
        XCTAssertNil(state.selected?.session)
        XCTAssertEqual(state.selected?.authType, .hosted)
        XCTAssertThrowsError(try state.save(first, now: 2))
        try state.save(hosted, now: 3)
        try state.select(target: "", adding: "self", remove: false, now: 4)
        let cancelled = state.active
        XCTAssertEqual(state.returnTo, "legacy")
        XCTAssertThrowsError(try state.select(target: "legacy", adding: nil, remove: false, now: 5))
        try state.select(target: "legacy", adding: nil, remove: true, now: 6)
        XCTAssertEqual(state.selected?.session, hosted)
        XCTAssertNil(state.returnTo)
        try state.select(target: "", adding: nil, remove: true, now: 7)
        XCTAssertFalse(state.retired.contains(state.active))
        XCTAssertEqual(state.retired, [cancelled, "legacy"])
        XCTAssertTrue(state.profiles.isEmpty)
        XCTAssertTrue(state.separateAlerts)
        XCTAssertNil(state.owner)
    }

    func testExactOriginAndCredentialRefresh() throws {
        var state = ShipDirectory()
        try state.save(first, now: 1)
        let auth = try XCTUnwrap(state.selected?.credential)
        let url = "https://test.local:8443"
        XCTAssertEqual(auth.header(for: URL(string: url + "/~/channel/1")!), "urbauth-~zod=first")
        for address in [url + "/~/login", "https://test.local:9443", "http://test.local:8443",
                        "https://test.local.evil:8443", "https://other@test.local:8443"] {
            XCTAssertNil(auth.header(for: URL(string: address)!))
        }
        XCTAssertThrowsError(try state.refresh(ship: "bus", url: url, cookie: auth.cookie))
        XCTAssertThrowsError(try state.refresh(ship: "zod", url: url + "0", cookie: auth.cookie))
        XCTAssertThrowsError(try state.refresh(ship: "zod", url: url, cookie: "urbauth-~zod=1\r\nX: 2"))
        XCTAssertThrowsError(try state.refresh(ship: "zod", url: url, cookie: "urbauth-~bus=2"))
        try state.refresh(ship: "zod", url: url, cookie: "urbauth-~zod=new")
        XCTAssertEqual(state.selected?.credential?.cookie, "urbauth-~zod=new")
        XCTAssertEqual(try decode(XCTUnwrap(state.selected?.session))["needsSplashSequence"] as? Bool, false)
    }

    func testFailedCommitAndOldActivationAfterRoundTrip() throws {
        var fail = false
        let store = ShipProfileStore(ShipDirectory()) { _ in
            if fail { throw CocoaError(.fileWriteOutOfSpace) }
        }
        let initial = store.activation
        try store.update(initial) { try $0.save(first, now: 1) }
        fail = true
        XCTAssertThrowsError(try store.update(initial) {
            try $0.select(target: "", adding: "self", remove: false, now: 2)
        })
        XCTAssertTrue(store.activation === initial)
        XCTAssertEqual(store.read(initial)?.selected?.session, first)
        fail = false
        try store.update(initial) { try $0.select(target: "", adding: "self", remove: false, now: 3) }
        let second = store.activation
        try store.update(second) { try $0.save(other, now: 4) }
        try store.update(second) { try $0.select(target: "legacy", adding: nil, remove: false, now: 5) }
        XCTAssertNil(store.read(initial))
        XCTAssertNil(store.cookie(initial, for: URL(string: "https://test.local:8443")!))
        XCTAssertThrowsError(try store.update(initial) { try $0.save("null", now: 6) })
        XCTAssertEqual(store.read(store.activation)?.selected?.session, first)
        XCTAssertTrue(store.activation.switched)
    }

    func testRemovalCleansOnlyRetiredFilesAndRetriesFailedSidecars() throws {
        let fm = FileManager.default
        let library = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let location = library.appendingPathComponent("default")
        try fm.createDirectory(at: location, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: library) }
        var state = ShipDirectory()
        try state.save(first, now: 1)
        try state.select(target: "", adding: "self", remove: false, now: 2)
        try state.save(other, now: 3)
        let second = state.active
        let originalFile = location.appendingPathComponent("tlon.sqlite")
        let files = ["", "-shm", "-wal", "-journal"].map {
            location.appendingPathComponent("tlon-\(second).sqlite" + $0)
        }
        try Data([42]).write(to: originalFile)
        for file in files { try Data([7]).write(to: file) }
        // A directory at the expected journal path must never be deleted.
        let journal = files[3]
        try fm.removeItem(at: journal)
        try fm.createDirectory(at: journal, withIntermediateDirectories: false)
        try state.select(target: "legacy", adding: nil, remove: true, now: 4)
        let store = ShipProfileStore(state) { _ in }
        let host = store.activation
        try store.cleanRetiredDatabases(host, in: library)
        XCTAssertEqual(store.read(host)?.retired, [second])
        XCTAssertTrue(fm.fileExists(atPath: journal.path))
        try fm.removeItem(at: journal)
        try Data([7]).write(to: journal)
        try store.cleanRetiredDatabases(host, in: library)
        XCTAssertEqual(store.read(host)?.retired, [])
        XCTAssertFalse(files.contains { fm.fileExists(atPath: $0.path) })
        XCTAssertEqual(try Data(contentsOf: originalFile), Data([42]))
        try store.update(host) { try $0.select(target: "", adding: nil, remove: true, now: 5) }
        XCTAssertThrowsError(try store.cleanRetiredDatabases(host, in: library))
        XCTAssertTrue(fm.fileExists(atPath: originalFile.path))
        try store.cleanRetiredDatabases(store.activation, in: library)
        XCTAssertFalse(fm.fileExists(atPath: originalFile.path))
    }

    func testSlowShipsShareADeliveryBudgetAndRotate() async {
        actor Attempts {
            var started = Set<Int>()
            var cancelled = Set<Int>()
            func check(_ index: Int) async {
                started.insert(index)
                do { try await Task.sleep(for: .seconds(3)) }
                catch { cancelled.insert(index) }
            }
        }
        let attempts = Attempts()
        let next = await ShipAlertBatch.run(count: 7, startingAt: 6, budget: .milliseconds(80)) {
            await attempts.check($0)
        }
        let started = await attempts.started
        let cancelled = await attempts.cancelled
        XCTAssertEqual(started, [6, 0])
        XCTAssertEqual(cancelled, started)
        XCTAssertEqual(next, 1)
    }

    func testActivitySummaryUsesOnlyNotifyingBase() throws {
        let data = Data(#"""
            [
                {"source":{"ship":"~bus"},"activity":{"notify":true,"recency":1,"notify-count":4}},
                {"source":{"base":null},"activity":{"notify":true,"recency":1000000000000,"notify-count":2}}
            ]
            """#.utf8)
        XCTAssertEqual(try ShipAlertSummary.parse(data), ShipAlertSummary(newest: 1000000000000, count: 2))
        let muted = Data(#"[{"source":{"base":null},"activity":{"notify":false,"recency":8,"notify-count":6}}]"#.utf8)
        XCTAssertEqual(try ShipAlertSummary.parse(muted), ShipAlertSummary(newest: 0, count: 0))
        XCTAssertThrowsError(try ShipAlertSummary.parse(Data("{}".utf8)))
    }

    func testOnlyNewInactiveActivityIsDelivered() throws {
        var state = ShipDirectory()
        try state.save(first, now: 1)
        let credential = try XCTUnwrap(state.selected?.credential)
        try state.select(target: "", adding: "hosted", remove: false, now: 5)
        try state.save(hosted, now: 6)
        XCTAssertFalse(state.shouldCheck(try XCTUnwrap(state.selected), background: true))
        XCTAssertNil(state.record(id: "legacy", credential: credential, background: false, newest: 4, count: 2))
        XCTAssertEqual(state.record(id: "legacy", credential: credential, background: false, newest: 7, count: 3), true)
        XCTAssertNil(state.record(id: "legacy", credential: credential, background: false, newest: 7, count: 3))
        XCTAssertTrue(state.profiles[0].hasActivity)
        try state.select(target: "legacy", adding: nil, remove: false, now: 8)
        XCTAssertFalse(state.profiles[0].hasActivity)
        XCTAssertNil(state.record(id: "legacy", credential: credential, background: false, newest: 9, count: 4))
        XCTAssertEqual(state.record(id: "legacy", credential: credential, background: true, newest: 9, count: 4), true)
        try state.select(target: state.owner!, adding: nil, remove: true, now: 10)
        XCTAssertNil(state.record(id: "legacy", credential: credential, background: true, newest: 11, count: 5))
    }
}
