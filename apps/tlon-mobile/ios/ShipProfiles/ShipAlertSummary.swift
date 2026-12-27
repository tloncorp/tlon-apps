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
