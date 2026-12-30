package uz.nasiyaguard.agent.data.network

import retrofit2.Response
import retrofit2.http.*
import uz.nasiyaguard.agent.data.model.*

/**
 * NasiyaGuard MDM REST API — all endpoints the Android agent uses.
 *
 * Base URL is read from DataStore (set during provisioning via the
 * enrollment QR "server_url" extra bundle) so we can't hard-code it
 * here; the Retrofit instance is created dynamically in ApiClient.
 */
interface ApiService {

    /**
     * One-time call after the agent is first installed on a device.
     * Binds this device's FCM token and verifies the IMEI matches.
     *
     * POST /api/device/enroll
     */
    @POST("api/device/enroll")
    suspend fun enroll(
        @Body request: EnrollRequest
    ): Response<EnrollResponse>

    /**
     * Polling heartbeat — called every 5 minutes by HeartbeatService.
     * Updates lastSeen, battery, and GPS; returns current status +
     * any pending commands.
     *
     * GET /api/device/status?code=ENC-...&battery=72&lat=41.3&lon=69.2
     */
    @GET("api/device/status")
    suspend fun getStatus(
        @Query("code")    code: String,
        @Query("battery") battery: Int,
        @Query("lat")     latitude: Double? = null,
        @Query("lon")     longitude: Double? = null,
        /** 1 when the lock screen can hold, 0 when the customer can leave it. */
        @Query("protected") isProtected: Int
    ): Response<DeviceStatusResponse>

    /**
     * Agent acknowledges that a command has been executed.
     *
     * POST /api/device/status   { code, commandId }
     */
    @POST("api/device/status")
    suspend fun acknowledgeCommand(
        @Body request: AckCommandRequest
    ): Response<AckCommandResponse>

    /**
     * Explicit location push (called after a GET_LOCATION command).
     *
     * POST /api/device/location
     */
    @POST("api/device/location")
    suspend fun updateLocation(
        @Body request: LocationUpdateRequest
    ): Response<LocationUpdateResponse>
}
