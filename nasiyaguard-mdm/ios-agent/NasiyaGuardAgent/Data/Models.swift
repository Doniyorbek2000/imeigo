import Foundation

// ─── Enums ────────────────────────────────────────────────────────────────────

enum DeviceStatus: String, Codable, Equatable {
    case active   = "ACTIVE"
    case warning  = "WARNING"
    case locked   = "LOCKED"
    case paidOff  = "PAID_OFF"

    var displayLabel: String {
        switch self {
        case .active:  return "✅ Faol"
        case .warning: return "⚠️ Ogohlantirish"
        case .locked:  return "🔴 Bloklangan"
        case .paidOff: return "✅ To'langan"
        }
    }

    var isLocked: Bool { self == .locked }
}

enum MdmCommandType: String, Codable {
    case lock          = "LOCK"
    case unlock        = "UNLOCK"
    case sendReminder  = "SEND_REMINDER"
    case getLocation   = "GET_LOCATION"
}

// ─── Enrollment ───────────────────────────────────────────────────────────────

struct EnrollRequest: Encodable {
    let enrollmentCode: String
    let imei: String
    let fcmToken: String?
}

struct EnrollResponse: Decodable {
    let ok: Bool
    let deviceId: String?
    let status: String?
    let lockMessage: String?
    let storePhone: String?
}

// ─── Heartbeat ────────────────────────────────────────────────────────────────

struct DeviceStatusResponse: Decodable {
    let status: String
    let lockMessage: String?
    let pendingCommands: [PendingCommand]
}

struct PendingCommand: Decodable {
    let id: String
    let command: String
}

// ─── Acknowledgement ──────────────────────────────────────────────────────────

struct AckCommandRequest: Encodable {
    let code: String
    let commandId: String
}

struct AckCommandResponse: Decodable {
    let ok: Bool
}

// ─── Location ─────────────────────────────────────────────────────────────────

struct LocationUpdateRequest: Encodable {
    let enrollmentCode: String
    let batteryPercent: Int
    let latitude: Double?
    let longitude: Double?
}

struct LocationUpdateResponse: Decodable {
    let ok: Bool
}

// ─── Errors ───────────────────────────────────────────────────────────────────

enum AgentError: LocalizedError {
    case notEnrolled
    case enrollNotFound
    case enrollImeiMismatch
    case serverError(String)
    case httpError(Int, String)
    case networkError(Error)
    case decodingError(Error)

    var errorDescription: String? {
        switch self {
        case .notEnrolled:          return "Qurilma ro'yxatdan o'tmagan"
        case .enrollNotFound:       return "Ro'yxatdan o'tkazish kodi topilmadi"
        case .enrollImeiMismatch:   return "IMEI mos kelmadi. Bu qurilma uchun kod emas."
        case .serverError(let m):   return "Server xatosi: \(m)"
        case .httpError(let c, let b): return "Server xatosi: HTTP \(c): \(b)"
        case .networkError(let e):  return "Tarmoq xatosi: \(e.localizedDescription)"
        case .decodingError(let e): return "Ma'lumot xatosi: \(e.localizedDescription)"
        }
    }
}
