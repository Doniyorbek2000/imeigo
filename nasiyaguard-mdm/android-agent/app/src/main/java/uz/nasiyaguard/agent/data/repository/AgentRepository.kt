package uz.nasiyaguard.agent.data.repository

import android.util.Log
import org.json.JSONObject
import retrofit2.Response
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
        // Retrofit leaves body() null on an error, so the HTTP code tells which one it is.
        when (response.code()) {
            404 -> throw EnrollException.NotFound()
            409 -> throw EnrollException.ImeiMismatch()
        }
        val body = response.body()
        val deviceId = body?.deviceId
            ?: throw EnrollException.Unknown("HTTP ${response.code()}")

        // Persist device ID and initial status
        dataStore.saveEnrollmentResult(
            deviceId = deviceId,
            status   = body.status ?: DeviceStatus.ACTIVE.name,
            sentFcmToken = fcmToken
        )
        body.storePhone?.let { dataStore.saveStorePhone(it) }
        body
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
        longitude: Double?,
        isProtected: Boolean
    ): Result<DeviceStatusResponse> = runCatching {
        val response = ApiClient.service.getStatus(
            code      = enrollmentCode,
            battery   = batteryPercent,
            latitude  = latitude,
            longitude = longitude,
            isProtected = if (isProtected) 1 else 0
        )
        val body = response.body()
            ?: releasedByStore(response)
            ?: throw IllegalStateException("Empty response (HTTP ${response.code()})")

        // Persist the latest status so the UI and LockActivity can read it
        dataStore.updateStatusFromHeartbeat(body)
        body
    }.also { result ->
        result.onFailure { Log.w(TAG, "heartbeat failed: ${it.message}") }
    }

    /**
     * The store deleted this phone. Only our API's explicit flag counts: a bare 404 (wrong route,
     * proxy, site down) must never free a phone.
     */
    private fun releasedByStore(response: Response<DeviceStatusResponse>): DeviceStatusResponse? {
        if (response.code() != 404) return null
        val released = runCatching {
            JSONObject(response.errorBody()?.string().orEmpty()).optBoolean("released")
        }.getOrDefault(false)
        return if (released) DeviceStatusResponse(DeviceStatus.PAID_OFF.name, null, emptyList()) else null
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
