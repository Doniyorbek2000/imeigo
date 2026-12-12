import Foundation
import Combine

/// Central observable state store — the iOS equivalent of AgentDataStore + DataStore.
/// All UI observes this via @EnvironmentObject or @ObservedObject.
/// All persistence goes through UserDefaults (Keychain for sensitive data in production).
@MainActor
final class AgentStore: ObservableObject {

    static let shared = AgentStore()
    private init() { loadFromDefaults() }

    // ── Published state (drives SwiftUI) ──────────────────────────────────────

    @Published var enrollmentCode: String?    = nil
    @Published var deviceId: String?          = nil
    @Published var serverUrl: String?         = nil
    @Published var storeId: String?           = nil
    @Published var fcmToken: String?          = nil
    @Published var deviceStatus: DeviceStatus = .active
    @Published var lockMessage: String?       = nil
    @Published var storePhone: String?        = nil
    @Published var isEnrolled: Bool           = false
    @Published var lastHeartbeat: Date?       = nil

    // ── UserDefaults keys ─────────────────────────────────────────────────────

    private enum Key {
        static let enrollmentCode = "ng_enrollment_code"
        static let deviceId       = "ng_device_id"
        static let serverUrl      = "ng_server_url"
        static let storeId        = "ng_store_id"
        static let fcmToken       = "ng_fcm_token"
        static let deviceStatus   = "ng_device_status"
        static let lockMessage    = "ng_lock_message"
        static let storePhone     = "ng_store_phone"
        static let isEnrolled     = "ng_is_enrolled"
        static let lastHeartbeat  = "ng_last_heartbeat"
    }

    private let defaults = UserDefaults.standard

    // ── Load from UserDefaults ────────────────────────────────────────────────

    private func loadFromDefaults() {
        enrollmentCode = defaults.string(forKey: Key.enrollmentCode)
        deviceId       = defaults.string(forKey: Key.deviceId)
        serverUrl      = defaults.string(forKey: Key.serverUrl)
        storeId        = defaults.string(forKey: Key.storeId)
        fcmToken       = defaults.string(forKey: Key.fcmToken)
        lockMessage    = defaults.string(forKey: Key.lockMessage)
        storePhone     = defaults.string(forKey: Key.storePhone)
        isEnrolled     = defaults.bool(forKey: Key.isEnrolled)

        if let raw = defaults.string(forKey: Key.deviceStatus),
           let status = DeviceStatus(rawValue: raw) {
            deviceStatus = status
        }
        if let ts = defaults.object(forKey: Key.lastHeartbeat) as? Date {
            lastHeartbeat = ts
        }
    }

    // ── Persist provisioning data (from QR scan) ──────────────────────────────

    func saveProvisioningData(
        enrollmentCode: String,
        serverUrl: String,
        storeId: String
    ) {
        self.enrollmentCode = enrollmentCode
        self.serverUrl      = serverUrl
        self.storeId        = storeId

        defaults.set(enrollmentCode, forKey: Key.enrollmentCode)
        defaults.set(serverUrl,      forKey: Key.serverUrl)
        defaults.set(storeId,        forKey: Key.storeId)
    }

    // ── Persist enrollment result ─────────────────────────────────────────────

    func saveEnrollmentResult(deviceId: String, status: String) {
        self.deviceId   = deviceId
        self.isEnrolled = true
        updateStatus(raw: status, lockMessage: nil)

        defaults.set(deviceId, forKey: Key.deviceId)
        defaults.set(true,     forKey: Key.isEnrolled)
    }

    // ── Update from heartbeat ─────────────────────────────────────────────────

    func updateFromHeartbeat(status: String, lockMessage: String?) {
        updateStatus(raw: status, lockMessage: lockMessage)
        lastHeartbeat = Date()
        defaults.set(Date(), forKey: Key.lastHeartbeat)
    }

    // ── FCM token ─────────────────────────────────────────────────────────────

    func saveFcmToken(_ token: String) {
        fcmToken = token
        defaults.set(token, forKey: Key.fcmToken)
    }

    func saveStorePhone(_ phone: String) {
        storePhone = phone
        defaults.set(phone, forKey: Key.storePhone)
    }

    // ── Internal status update ────────────────────────────────────────────────

    private func updateStatus(raw: String, lockMessage: String?) {
        deviceStatus      = DeviceStatus(rawValue: raw) ?? .active
        self.lockMessage  = lockMessage

        defaults.set(raw, forKey: Key.deviceStatus)
        if let msg = lockMessage {
            defaults.set(msg, forKey: Key.lockMessage)
        } else {
            defaults.removeObject(forKey: Key.lockMessage)
        }
    }
}
