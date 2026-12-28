package uz.nasiyaguard.agent.data.local

import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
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

    /** The FCM token the server already has */
    val FCM_TOKEN_SENT = stringPreferencesKey("fcm_token_sent")

    /** When the server first reported PAID_OFF (or that the store removed the phone) */
    val PAID_OFF_SINCE = longPreferencesKey("paid_off_since")

    /** Epoch ms after which an unpaid phone locks by itself, even offline */
    val LOCK_AT = longPreferencesKey("lock_at")

    /** Next unpaid installment: epoch ms and so'm */
    val NEXT_DUE_AT = longPreferencesKey("next_due_at")
    val NEXT_DUE_AMOUNT = longPreferencesKey("next_due_amount")

    /** The buyer's installment as the server sent it (JSON), so the screen also works offline */
    val INSTALLMENT = stringPreferencesKey("installment")

    /** Server path of the store logo that is saved in the app's files */
    val STORE_LOGO = stringPreferencesKey("store_logo")

    /** Epoch ms of the last answer from the server */
    val LAST_SYNC_AT = longPreferencesKey("last_sync_at")

    /** Epoch day of the last payment reminder, so there is one a day */
    val LAST_REMINDER_DAY = longPreferencesKey("last_reminder_day")

    /** The customer has answered the location consent */
    val LOCATION_ASKED = booleanPreferencesKey("location_asked")

    /** Whether Device Admin is currently active */
    val DEVICE_ADMIN_ACTIVE = booleanPreferencesKey("device_admin_active")
}
