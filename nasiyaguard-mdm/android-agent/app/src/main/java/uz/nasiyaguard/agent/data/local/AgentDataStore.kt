package uz.nasiyaguard.agent.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.preferencesDataStore
import com.google.gson.Gson
import com.google.gson.JsonSyntaxException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import uz.nasiyaguard.agent.data.model.AgentPrefs
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.data.model.DeviceStatusResponse
import uz.nasiyaguard.agent.data.model.Installment
import java.time.Instant
import java.time.format.DateTimeParseException

/** Extension property: one DataStore instance per application context */
val Context.agentDataStore: DataStore<Preferences>
    by preferencesDataStore(name = "agent_prefs")

fun isLocked(status: DeviceStatus, lockAt: Long?, now: Long): Boolean =
    status == DeviceStatus.LOCKED || (status != DeviceStatus.PAID_OFF && lockAt != null && now >= lockAt)

private fun String.toEpochMs(): Long? = try {
    Instant.parse(this).toEpochMilli()
} catch (e: DateTimeParseException) {
    null
}

private fun <T> MutablePreferences.setOrRemove(key: Preferences.Key<T>, value: T?) {
    if (value == null) remove(key) else set(key, value)
}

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

    val installmentFlow: Flow<Installment?> = context.agentDataStore.data
        .map { it[PrefsKeys.INSTALLMENT] }
        .distinctUntilChanged()
        .map { json ->
            try {
                Gson().fromJson(json, Installment::class.java)
            } catch (e: JsonSyntaxException) {
                null // written by another version; the next heartbeat replaces it
            }
        }

    val storeLogoFlow: Flow<String?> = context.agentDataStore.data
        .map { it[PrefsKeys.STORE_LOGO] }
        .distinctUntilChanged()

    suspend fun setStoreLogo(path: String?) {
        context.agentDataStore.edit { it.setOrRemove(PrefsKeys.STORE_LOGO, path) }
    }

    val lastSyncFlow: Flow<Long?> = context.agentDataStore.data
        .map { it[PrefsKeys.LAST_SYNC_AT] }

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
    suspend fun saveEnrollmentResult(deviceId: String, status: String, sentFcmToken: String?) {
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.DEVICE_ID]     = deviceId
            prefs[PrefsKeys.DEVICE_STATUS] = status
            prefs[PrefsKeys.IS_ENROLLED]   = true
            if (sentFcmToken != null) prefs[PrefsKeys.FCM_TOKEN_SENT] = sentFcmToken
        }
    }

    /** Update status and lock message from every heartbeat response. */
    suspend fun updateStatusFromHeartbeat(response: DeviceStatusResponse) {
        val status = response.status
        val lockMessage = response.lockMessage
        context.agentDataStore.edit { prefs ->
            prefs[PrefsKeys.DEVICE_STATUS] = status
            if (status != DeviceStatus.PAID_OFF.name) {
                prefs.remove(PrefsKeys.PAID_OFF_SINCE)
            } else if (prefs[PrefsKeys.PAID_OFF_SINCE] == null) {
                prefs[PrefsKeys.PAID_OFF_SINCE] = System.currentTimeMillis()
            }
            prefs.setOrRemove(PrefsKeys.LOCK_AT, response.lockAt?.toEpochMs())
            prefs.setOrRemove(PrefsKeys.NEXT_DUE_AT, response.nextPayment?.dueDate?.toEpochMs())
            prefs.setOrRemove(PrefsKeys.NEXT_DUE_AMOUNT, response.nextPayment?.amount)
            prefs.setOrRemove(PrefsKeys.INSTALLMENT, response.installment?.let { Gson().toJson(it) })
            prefs[PrefsKeys.LAST_SYNC_AT] = System.currentTimeMillis()
            if (lockMessage != null) {
                prefs[PrefsKeys.LOCK_MESSAGE] = lockMessage
            } else {
                prefs.remove(PrefsKeys.LOCK_MESSAGE)
            }
        }
    }

    /** Locked by the store, or the payment deadline has passed (decided on the phone, so it works offline). */
    suspend fun isLocked(now: Long = System.currentTimeMillis()): Boolean =
        isLocked(getDeviceStatus(), context.agentDataStore.data.first()[PrefsKeys.LOCK_AT], now)

    val isLockedFlow: Flow<Boolean> = context.agentDataStore.data.map { isLocked() }

    suspend fun getNextPayment(): Pair<Long, Long>? {
        val prefs = context.agentDataStore.data.first()
        return (prefs[PrefsKeys.NEXT_DUE_AT] ?: return null) to (prefs[PrefsKeys.NEXT_DUE_AMOUNT] ?: return null)
    }

    /** True once per calendar day. */
    suspend fun claimReminder(epochDay: Long): Boolean {
        if (context.agentDataStore.data.first()[PrefsKeys.LAST_REMINDER_DAY] == epochDay) return false
        context.agentDataStore.edit { it[PrefsKeys.LAST_REMINDER_DAY] = epochDay }
        return true
    }

    suspend fun getPaidOffSince(): Long? =
        context.agentDataStore.data.first()[PrefsKeys.PAID_OFF_SINCE]

    suspend fun getSentFcmToken(): String? =
        context.agentDataStore.data.first()[PrefsKeys.FCM_TOKEN_SENT]

    suspend fun isLocationAsked(): Boolean =
        context.agentDataStore.data.first()[PrefsKeys.LOCATION_ASKED] ?: false

    suspend fun setLocationAsked() {
        context.agentDataStore.edit { it[PrefsKeys.LOCATION_ASKED] = true }
    }

    /** The phone has been released: forget the store and the customer's debt. */
    suspend fun clear() {
        context.agentDataStore.edit { it.clear() }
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
