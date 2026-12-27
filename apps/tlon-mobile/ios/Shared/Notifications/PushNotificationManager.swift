//
//  PushNotificationManager.swift
//  Pocket
//
//  Created by Alec Ananian on 1/29/23.
//

import Foundation
import Intents
import NotificationCenter

@objc final class PushNotificationManager: NSObject {
    enum ParseNotificationResult {
        case notify(uid: String, event: Any)
        case message(message: String)
        case dismiss
        case invalid
        case failedFetchContents(Error)
    }

    static func parseNotificationUserInfo(_ userInfo: [AnyHashable: Any]) async -> ParseNotificationResult {
        guard !ShipAlertRouting.separate, let action = userInfo["action"] as? String else {
            return .invalid
        }


        switch action {
        case "notify":
            guard let uid = userInfo["uid"] as? String else {
                return .invalid
            }

            do {
                let aerData = try await PocketAPI.shared.fetchRawPushNotificationContents(uid)
                let event = try JSONSerialization.jsonObject(with: aerData)
                return .notify(uid: uid, event: event)
            } catch {
                return .failedFetchContents(error)
            }
        case "message":
            guard let message = userInfo["message"] as? String else {
                return .invalid
            }
            return .message(message: message)
        case "dismiss":
            return .dismiss

        default:
            return .invalid
        }
    }
}
