import Foundation
import CoreLocation

/// Single source of truth for all agent→server calls.
/// Methods update AgentStore on success so the UI reacts automatically.
final class AgentRepository {

    static let shared = AgentRepository()
    private init() {}

    private let api      = ApiClient.shared
    private let store    = AgentStore.shared
    private let location = LocationManager.shared

    // ── Enrollment ────────────────────────────────────────────────────────────

    func enroll(
        enrollmentCode: String,
        fcmToken: String?
    ) async throws {
        guard !enrollmentCode.isEmpty else { throw AgentError.notEnrolled }

        let response: EnrollResponse
        do {
            response = try await api.enroll(
                EnrollRequest(
                    enrollmentCode: enrollmentCode,
                    imei:           DeviceInfo.imei,
                    fcmToken:       fcmToken
                )
            )
        } catch AgentError.httpError(404, _) {
            throw AgentError.enrollNotFound
        } catch AgentError.httpError(409, _) {
            throw AgentError.enrollImeiMismatch
        }

        guard response.ok, let deviceId = response.deviceId else {
            throw AgentError.serverError("Unknown")
        }

        await MainActor.run {
            store.saveEnrollmentResult(
                deviceId: deviceId,
                status:   response.status ?? DeviceStatus.active.rawValue
            )
            if let phone = response.storePhone {
                store.saveStorePhone(phone)
            }
        }
    }

    // ── Heartbeat ─────────────────────────────────────────────────────────────

    /// Returns pending commands so the caller can execute them.
    func sendHeartbeat() async throws -> [PendingCommand] {
        guard let code = await store.enrollmentCode else { throw AgentError.notEnrolled }

        let (lat, lon) = location.lastCoordinate
        let battery    = DeviceInfo.batteryPercent

        let response = try await api.getStatus(
            code:      code,
            battery:   battery,
            latitude:  lat,
            longitude: lon
        )

        await MainActor.run {
            store.updateFromHeartbeat(
                status:      response.status,
                lockMessage: response.lockMessage
            )
        }

        return response.pendingCommands
    }

    // ── Acknowledge command ───────────────────────────────────────────────────

    func acknowledgeCommand(commandId: String) async throws {
        guard let code = await store.enrollmentCode else { throw AgentError.notEnrolled }
        _ = try await api.acknowledgeCommand(AckCommandRequest(code: code, commandId: commandId))
    }

    // ── Location push ─────────────────────────────────────────────────────────

    func pushLocation() async throws {
        guard let code = await store.enrollmentCode else { throw AgentError.notEnrolled }
        let (lat, lon) = location.lastCoordinate
        _ = try await api.updateLocation(
            LocationUpdateRequest(
                enrollmentCode: code,
                batteryPercent: DeviceInfo.batteryPercent,
                latitude:       lat,
                longitude:      lon
            )
        )
    }
}
