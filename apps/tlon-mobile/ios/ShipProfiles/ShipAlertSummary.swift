import Foundation

struct ShipAlertSummary: Equatable {
    let newest: Int64
    let count: Int

    private struct Entry: Decodable {
        struct Source: Decodable {
            enum Keys: String, CodingKey { case base }
            let isBase: Bool

            init(from decoder: Decoder) throws {
                isBase = try decoder.container(keyedBy: Keys.self).contains(.base)
            }
        }

        struct Activity: Decodable {
            let notify: Bool
            let recency: Int64
            let count: Int

            enum CodingKeys: String, CodingKey {
                case notify, recency
                case count = "notify-count"
            }
        }

        let source: Source
        let activity: Activity
    }

    static func parse(_ data: Data) throws -> ShipAlertSummary {
        let entries = try JSONDecoder().decode([Entry].self, from: data)
        guard let activity = entries.first(where: { $0.source.isBase && $0.activity.notify })?.activity else {
            return ShipAlertSummary(newest: 0, count: 0)
        }
        return ShipAlertSummary(newest: activity.recency, count: activity.count)
    }
}

/// Share one deadline across all ships. Resume at the next untried ship so
/// two offline hosts at the start of the list can't starve the rest.
enum ShipAlertBatch {
    static func run(count: Int, startingAt start: Int, budget: Duration = .seconds(15),
                    check: @escaping @Sendable (Int) async -> Void) async -> Int {
        guard count > 0 else { return 0 }
        return await withTaskGroup(of: Bool.self) { group in
            group.addTask {
                try? await Task.sleep(for: budget)
                return false
            }
            defer { group.cancelAll() }
            var next = start % count
            var remaining = count
            var running = 0
            while !group.isCancelled {
                while running < 2 && remaining > 0 {
                    let index = next
                    group.addTask {
                        await check(index)
                        return true
                    }
                    next = (next + 1) % count
                    running += 1
                    remaining -= 1
                }
                guard running > 0, await group.next() == true else { break }
                running -= 1
            }
            return next
        }
    }
}
