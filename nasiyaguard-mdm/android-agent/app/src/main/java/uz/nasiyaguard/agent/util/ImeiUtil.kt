package uz.nasiyaguard.agent.util

import android.content.Context
import android.telephony.TelephonyManager
import android.util.Log

object ImeiUtil {
    private const val TAG = "ImeiUtil"

    /**
     * Reads the device IMEI via TelephonyManager.
     *
     * Returns the 15-digit IMEI string or empty string if unavailable.
     * Android 10+ restricts READ_PHONE_STATE for non-system apps; on those
     * devices without Device Owner provisioning this will return "".
     * The server validates the IMEI and returns IMEI_MISMATCH if empty.
     */
    fun getImei(context: Context): String {
        return try {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
            @Suppress("HardwareIds")
            tm.imei ?: ""
        } catch (e: SecurityException) {
            Log.w(TAG, "READ_PHONE_STATE denied: ${e.message}")
            ""
        } catch (e: Exception) {
            Log.w(TAG, "IMEI read failed: ${e.message}")
            ""
        }
    }

    /** Basic Luhn check — same algorithm used by the server. */
    fun isValidLuhn(imei: String): Boolean {
        if (imei.length != 15 || !imei.all { it.isDigit() }) return false
        var sum = 0
        for (i in imei.indices) {
            var digit = imei[imei.length - 1 - i].digitToInt()
            if (i % 2 == 1) {
                digit *= 2
                if (digit > 9) digit -= 9
            }
            sum += digit
        }
        return sum % 10 == 0
    }
}
