package uz.nasiyaguard.agent.data.repository

import android.util.Log
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.*
import uz.nasiyaguard.agent.data.network.ApiClient

private const val TAG = "AgentRepository"

/**
 * Single source of truth for all agent→server communication.
 *
 * Every public method returns a [Result] so callers can distinguish:
 *   - Success(value)
 *   - Failure(NetworkException | ServerException | EnrollException)
 */
class AgentRepository(private val dataStore: AgentDataStore) {

    // ─── Enrollment ───────────────────────────────────────────────────────────

    /**
     * Called once after the agent reads its provisioning bundle.
     * Sends enrollment code + IMEI to the server; persists the returned device ID.
     */
    suspend fun enroll(
        enrollmentCode: String,
        imei: String,
        fcmToken: String?
    ): Result<EnrollResponse> = runCatching {
        val response = ApiClient.service.enroll(
            EnrollRequest(
                enrollmentCode = enrollmentCode,
                imei           = imei,
                fcmToken       = fcmToken
            )
        )
        val body = response.body()
            ?: throw IllegalStateException("Empty response body (HTTP ${response.code()})")

        when {
            body.ok == true && body.deviceId != null -> {
                // Persist device ID and initial status
                dataStore.saveEnrollmentResult(
                    deviceId = body.deviceId,
                    status   = body.status ?: DeviceStatus.ACTIVE.name
                )
                body
            }
            body.error == "NOT_FOUND"    -> throw EnrollException.NotFound()
            body.error == "IMEI_MISMATCH" -> throw EnrollException.ImeiMismatch()
            else -> throw EnrollException.Unknown(body.error ?: "Unknown error")
        }
    }.also { result ->
        result.onFailure { Log.e(TAG, "enroll failed: ${it.message}", it) }
    }

    // ─── Heartbeat ────────────────────────────────────────────────────────────

    /**
     * Polling heartbeat — called every 5 minutes by HeartbeatService.
     * Updates server-side lastSeen/battery/GPS; returns current status
     * and pending commands.
     *
     * Also persists the new status to DataStore so the UI always
     * reflects the latest server state.
     */
    suspend fun sendHeartbeat(
        enrollmentCode: String,
        batteryPercent: Int,
        latitude: Double?,
        longitude: Double?
    ): Result<DeviceStatusResponse> = runCatching {
        val response = ApiClient.service.getStatus(
            code      = enrollmentCode,
            battery   = batteryPercent,
            latitude  = latitude,
            longitude = longitude
        )
        val body = response.body()
            ?: throw IllegalStateException("Empty response (HTTP ${response.code()})")

        // Persist the latest status so the UI and LockActivity can read it
        dataStore.updateStatusFromHeartbeat(
            status      = body.status,
            lockMessage = body.lockMessage
        )
        body
    }.also { result ->
        result.onFailure { Log.w(TAG, "heartbeat failed: ${it.message}") }
    }

    // ─── Command acknowledgement ──────────────────────────────────────────────

    /**
     * Tell the server that a command has been executed on this device.
     * Called immediately after executing each pending command locally.
     */
    suspend fun acknowledgeCommand(
        enrollmentCode: String,
        commandId: String
    ): Result<AckCommandResponse> = runCatching {
        val response = ApiClient.service.acknowledgeCommand(
            AckCommandRequest(code = enrollmentCode, commandId = commandId)
        )
        response.body()
            ?: throw IllegalStateException("Empty ack response (HTTP ${response.code()})")
    }.also { result ->
        result.onFailure { Log.w(TAG, "ack failed for $commandId: ${it.message}") }
    }

    // ─── Location update ──────────────────────────────────────────────────────

    /**
     * Push an explicit location update. Called after receiving a
     * GET_LOCATION command from the server.
     */
    suspend fun updateLocation(
        enrollmentCode: String,
        batteryPercent: Int,
        latitude: Double?,
        longitude: Double?
    ): Result<LocationUpdateResponse> = runCatching {
        val response = ApiClient.service.updateLocation(
            LocationUpdateRequest(
                enrollmentCode = enrollmentCode,
                batteryPercent = batteryPercent,
                latitude       = latitude,
                longitude      = longitude
            )
        )
        response.body()
            ?: throw IllegalStateException("Empty location response (HTTP ${response.code()})")
    }.also { result ->
        result.onFailure { Log.w(TAG, "location update failed: ${it.message}") }
    }
}

// ─── Typed exceptions ─────────────────────────────────────────────────────────

sealed class EnrollException(message: String) : Exception(message) {
    class NotFound    : EnrollException("Enrollment code not found on server")
    class ImeiMismatch: EnrollException("IMEI does not match the enrolled device")
    class Unknown(msg: String) : EnrollException(msg)
}
