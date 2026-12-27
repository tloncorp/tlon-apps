import Foundation

/// Each React host holds the activation it started with. Comparing the object,
/// not the ship ID, rejects a stale callback even after A → B → A.
final class ShipProfileStore {
    /// All React hosts must share one activation history. A Keychain error
    /// before the first unlock isn't a store and must be retryable.
    final class Loader {
        private let lock = NSLock()
        private let open: () throws -> ShipProfileStore
        private var loaded: ShipProfileStore?

        init(open: @escaping () throws -> ShipProfileStore) {
            self.open = open
        }

        func load() -> ShipProfileStore? {
            lock.withLock {
                if let loaded { return loaded }
                loaded = try? open()
                return loaded
            }
        }
    }

    final class Activation {
        let id: String
        let switched: Bool

        init(id: String, switched: Bool) {
            self.id = id
            self.switched = switched
        }
    }

    private let lock = NSLock()
    private var directory: ShipDirectory
    private var current: Activation
    private var credential: ShipCredential?
    private let persist: (ShipDirectory) throws -> Void

    init(_ directory: ShipDirectory, persist: @escaping (ShipDirectory) throws -> Void) {
        self.directory = directory
        self.current = Activation(id: directory.active, switched: false)
        self.credential = directory.selected?.credential
        self.persist = persist
    }

    var activation: Activation { lock.withLock { current } }

    func read(_ activation: Activation) -> ShipDirectory? {
        lock.withLock { activation === current ? directory : nil }
    }

    func cookie(_ activation: Activation, for url: URL) -> String? {
        lock.withLock { activation === current ? credential?.header(for: url) : nil }
    }

    /// The incoming host calls this after op-sqlite releases the outgoing
    /// handles. Leave incomplete deletions queued for the next launch.
    func cleanRetiredDatabases(_ activation: Activation, in library: URL) throws {
        try update(activation) { directory in
            let saved = Set(directory.profiles.map(\.id) + [directory.active])
            directory.retired.removeAll { id in
                guard !saved.contains(id), id == ShipDirectory.original || UUID(uuidString: id) != nil
                else { return false }
                let name = id == ShipDirectory.original ? "tlon.sqlite" : "tlon-\(id).sqlite"
                for suffix in ["", "-shm", "-wal", "-journal"] {
                    let file = library.appendingPathComponent("default/" + name + suffix)
                    do {
                        guard try file.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true
                        else { return false }
                        try FileManager.default.removeItem(at: file)
                    } catch let error as CocoaError where error.code == .fileReadNoSuchFile || error.code == .fileNoSuchFile {
                        continue
                    } catch {
                        return false
                    }
                }
                return true
            }
        }
    }

    /// Publish only after one durable write. A failed write leaves the original
    /// React host, cookie and database selection intact.
    @discardableResult
    func update<T>(_ activation: Activation, _ change: (inout ShipDirectory) throws -> T) throws -> T {
        try lock.withLock {
            guard activation === current else { throw ShipDirectory.Failure.retired }
            var next = directory
            let result = try change(&next)
            try persist(next)
            if next.active != directory.active {
                current = Activation(id: next.active, switched: true)
            }
            credential = next.selected?.credential
            directory = next
            return result
        }
    }
}
