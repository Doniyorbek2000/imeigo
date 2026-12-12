package uz.nasiyaguard.agent.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import uz.nasiyaguard.agent.data.model.AgentPrefs
import uz.nasiyaguard.agent.data.model.DeviceStatus

/** Extension property: one DataStore instance per application context */
val Context.agentDataStore: DataStore<Preferences>
    by preferencesDataStore(name = "agent_prefs")

/**
 * Thin wrapper around DataStore<Preferences> exposing typed reads and writes
 * for everything the agent needs to persist.
 */
class AgentDataStore(private val context: Context) {

    // ─── Reactive flows ───────────────────────────────────────────────────────

    val enrollmentCodeFlow: Flow<String?> = context.agentDataStore.data
        .map { it[PrefsKeys.ENROLLMENT_CODE] }

    val serverUrlFlow: Flow<String?> = context.agentDataStore.data
        .map { it[PrefsKeys.SERVER_URL] }

    val deviceStatusFlow: Flow<DeviceStatus> = context.agentDataStore.data
        .map { prefs ->
            prefs[PrefsKeys.DEVICE_STATUS]
                ?.let { runCatching { DeviceStatus.valueOf(it) }.getOrNull() }
                ?: DeviceStatus.ACTIVE
        }

    val lockMessageFlow: Flow<String?> = context.agentDataStore.data
        .map { it[PrefsKeys.LOCK_MESSAGE] }

    val isEnrolledFlow: Flow<Boolean> = context.agentDataStore.data
        .map { it[PrefsKeys.IS_ENROLLED] ?: false }

    // ─── One-shot reads ───────────────────────────────────────────────────────

    suspend fun getEnrollmentCode(): String? =
        context.agentDataStore.data.first()[PrefsKeys.ENROLLMENT_CODE]

    suspend fun getServerUrl(): String? =
        context.agentDataStore.data.first()[PrefsKeys.SERVER_URL]

    suspend fun getFcmToken(): String? =
        context.agentDataStore.data.first()[PrefsKeys.FCM_TOKEN]

    suspend fun isEnrolled(): Boolean =
        context.agentDataStore.data.first()[PrefsKeys.IS_ENROLLED] ?: false

    suspend fun getDeviceStatus(): DeviceStatus {
        val raw = context.agentDataStore.data.first()[PrefsKeys.DEVICE_STATUS]
        return raw?.let { runCatching { DeviceStatus.valueOf(it) }.getOrNull() }
            ?: DeviceStatus.ACTIVE
    }

    suspend fun getLockMessage(): String? =
        context.agentDataStore.data.first()[PrefsKeys.LOCK_MESSAGE]

    suspend fun getStorePhone(): String? =
        context.agentDataStore.data.first()[PrefsKeys.STORE_PHONE]

    /**
     * Returns all persisted agent state as a single snapshot.
     * Returns null if the agent has never been enrolled.
     */
    suspend fun getAgentPrefs(): AgentPrefs? {
        val prefs = context.agentDataStore.data.first()
        val code = prefs[PrefsKeys.ENROLLMENT_CODE] ?: return null
        val deviceId = prefs[PrefsKeys.DEVICE_ID] ?: return null
        val serverUrl = prefs[PrefsKeys.SERVER_URL] ?: return null
        return AgentPrefs(
            enrollmentCode = code,
            deviceId       = deviceId,
            serverUrl      = serverUrl,
            status         = prefs[PrefsKeys.DEVICE_STATUS]
                ?.let { runCatching { DeviceStatus.valueOf(it) }.getOrNull() }
                ?: DeviceStatus.ACTIVE,
            lockMessage    = prefs[PrefsKeys.LOCK_MESSAGE],
            storePhone     = prefs[PrefsKeys.STORE_PHONE]
        )
    }

    // ─── Writes ───────────────────────────────────────────────────────────────

    /** Persist provisioning data from the QR bundle (called once at first boot). */
    suspend fun saveProvisioningData(
        enrollmentCode: String,
        serverUrl: String,
        storeId: String
    ) {
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.ENROLLMENT_CODE] = enrollmentCode
            prefs[PrefsKeys.SERVER_URL]      = serverUrl
            prefs[PrefsKeys.STORE_ID]        = storeId
        }
    }

    /** Called after a successful /api/device/enroll response. */
    suspend fun saveEnrollmentResult(deviceId: String, status: String) {
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.DEVICE_ID]     = deviceId
            prefs[PrefsKeys.DEVICE_STATUS] = status
            prefs[PrefsKeys.IS_ENROLLED]   = true
        }
    }

    /** Update status and lock message from every heartbeat response. */
    suspend fun updateStatusFromHeartbeat(
        status: String,
        lockMessage: String?
    ) {
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.DEVICE_STATUS] = status
            if (lockMessage != null) {
                prefs[PrefsKeys.LOCK_MESSAGE] = lockMessage
            } else {
                prefs.remove(PrefsKeys.LOCK_MESSAGE)
            }
        }
    }

    /** Persist the latest FCM token (called from NasiyaFcmService). */
    suspend fun saveFcmToken(token: String) {
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.FCM_TOKEN] = token
        }
    }

    suspend fun saveStorePhone(phone: String) {
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.STORE_PHONE] = phone
        }
    }

    suspend fun setDeviceAdminActive(active: Boolean) {
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.DEVICE_ADMIN_ACTIVE] = active
        }
    }
}
