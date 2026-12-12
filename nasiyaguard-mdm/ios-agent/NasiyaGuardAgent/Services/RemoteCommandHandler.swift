import Foundation
import UserNotifications

/// Handles APNs data-only (silent) push notifications containing MDM commands.
///
/// The server sends a silent push instead of (or in addition to) the heartbeat
/// for time-sensitive commands like LOCK. The payload matches the Android FCM:
///
///   {
///     "aps": { "content-available": 1 },
///     "command": "LOCK",
///     "command_id": "clog_...",
///     "lock_message": "..."
///   }
final class RemoteCommandHandler {

    static let shared = RemoteCommandHandler()
    private init() {}

    private let executor = HeartbeatExecutor.shared

    func handle(userInfo: [AnyHashable: Any]) async {
        guard let commandStr = userInfo["command"] as? String else {
            // No explicit command — treat as a nudge to run the heartbeat
            await executor.runOnce()
            return
        }

        let commandId   = userInfo["command_id"]   as? String ?? ""
        let lockMessage = userInfo["lock_message"] as? String

        guard let command = MdmCommandType(rawValue: commandStr) else {
            print("[RemoteCommandHandler] Unknown command: \(commandStr)")
            return
        }

        // Update lock message in store before showing UI
        if command == .lock, let msg = lockMessage {
            await MainActor.run {
                AgentStore.shared.updateFromHeartbeat(
                    status:      DeviceStatus.locked.rawValue,
                    lockMessage: msg
                )
            }
            NotificationCenter.default.post(name: .deviceShouldShowLock, object: nil)
            LockNotification.show(message: msg)
        } else if command == .unlock {
            await MainActor.run {
                AgentStore.shared.updateFromHeartbeat(
                    status:      DeviceStatus.active.rawValue,
                    lockMessage: nil
                )
            }
            LockNotification.cancel()
        } else if command == .sendReminder {
            ReminderNotification.show(message: lockMessage)
        }

        // Acknowledge (non-GET_LOCATION commands)
        if command != .getLocation, !commandId.isEmpty {
            try? await AgentRepository.shared.acknowledgeCommand(commandId: commandId)
        }
    }
}

// ─── Lock notification ────────────────────────────────────────────────────────

enum LockNotification {
    static func show(message: String? = nil) {
        let content = UNMutableNotificationContent()
        content.title    = "To'lov Eslatmasi"
        content.body     = message ?? "Telefoningiz to'lov muddati o'tganligi sababli bloklangan."
        content.sound    = .defaultCritical
        content.badge    = 1
        content.categoryIdentifier = "LOCK"

        let request = UNNotificationRequest(
            identifier: "nasiyaguard_lock",
            content:    content,
            trigger:    nil   // immediate
        )
        UNUserNotificationCenter.current().add(request)
    }

    static func cancel() {
        UNUserNotificationCenter.current()
            .removeDeliveredNotifications(withIdentifiers: ["nasiyaguard_lock"])
        UNUserNotificationCenter.current()
            .removePendingNotificationRequests(withIdentifiers: ["nasiyaguard_lock"])
        UIApplication.shared.applicationIconBadgeNumber = 0
    }
}

// ─── Reminder notification ────────────────────────────────────────────────────

enum ReminderNotification {
    static func show(message: String?) {
        let content = UNMutableNotificationContent()
        content.title = "To'lov Eslatmasi"
        content.body  = message ?? "To'lov sanasi yaqinlashmoqda. Iltimos, o'z vaqtida to'lang."
        content.sound = .default

        let request = UNNotificationRequest(
            identifier: "nasiyaguard_reminder_\(Date().timeIntervalSince1970)",
            content:    content,
            trigger:    nil
        )
        UNUserNotificationCenter.current().add(request)
    }
}

import UIKit   // needed for applicationIconBadgeNumber
