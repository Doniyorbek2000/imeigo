package uz.nasiyaguard.agent.data.local

import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey

/**
 * DataStore preference keys for the agent's persisted state.
 *
 * All values survive process kills and reboots (stored in
 * files/datastore/agent_prefs.preferences_pb).
 */
object PrefsKeys {
    /** ENC-XXXXXXXXXXXX — the provisioning / enrollment code */
    val ENROLLMENT_CODE = stringPreferencesKey("enrollment_code")

    /** Server-side device ID returned from /api/device/enroll */
    val DEVICE_ID = stringPreferencesKey("device_id")

    /** MDM server URL set during provisioning (from QR bundle "server_url") */
    val SERVER_URL = stringPreferencesKey("server_url")

    /** Store ID from provisioning QR bundle ("store_id") */
    val STORE_ID = stringPreferencesKey("store_id")

    /** Firebase Cloud Messaging registration token */
    val FCM_TOKEN = stringPreferencesKey("fcm_token")

    /** Current device status as string ("ACTIVE" | "WARNING" | "LOCKED" | "PAID_OFF") */
    val DEVICE_STATUS = stringPreferencesKey("device_status")

    /** Lock message from the most recent LOCK command */
    val LOCK_MESSAGE = stringPreferencesKey("lock_message")

    /** Store phone number for display on the lock screen */
    val STORE_PHONE = stringPreferencesKey("store_phone")

    /** Whether the agent has successfully completed initial enrollment */
    val IS_ENROLLED = booleanPreferencesKey("is_enrolled")

    /** Whether Device Admin is currently active */
    val DEVICE_ADMIN_ACTIVE = booleanPreferencesKey("device_admin_active")
}
