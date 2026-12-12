package uz.nasiyaguard.agent.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.service.HeartbeatService
import uz.nasiyaguard.agent.ui.LockActivity

/**
 * Boot Receiver — restores the agent's foreground service after a device restart.
 *
 * Handles three intents:
 *   BOOT_COMPLETED         — normal boot (user unlocked)
 *   LOCKED_BOOT_COMPLETED  — Direct Boot (fires before credential unlock)
 *   MY_PACKAGE_REPLACED    — after a self-update OTA install
 *
 * What it does:
 *   1. Reads the enrolled status from DataStore.
 *   2. If not enrolled → nothing to do, return early.
 *   3. If enrolled and LOCKED → immediately shows LockActivity.
 *   4. Always (re)starts HeartbeatService so the 5-minute polling resumes.
 *
 * Direct Boot note: DataStore is NOT available before credential unlock because
 * it uses credential-encrypted storage by default. On LOCKED_BOOT_COMPLETED we
 * can only start HeartbeatService; it will read prefs once the user unlocks.
 */
class BootReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "BootReceiver"
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        Log.i(TAG, "Received: $action")

        when (action) {
            Intent.ACTION_BOOT_COMPLETED,
            "android.intent.action.MY_PACKAGE_REPLACED" -> {
                // Credential storage is available — read full state
                scope.launch {
                    handleFullBoot(context)
                }
            }

            "android.intent.action.LOCKED_BOOT_COMPLETED" -> {
                // Direct Boot: storage not available yet — just restart the service shell.
                // HeartbeatService will wait until credentials are available.
                Log.d(TAG, "Direct boot — starting HeartbeatService in limited mode")
                HeartbeatService.start(context)
            }
        }
    }

    private suspend fun handleFullBoot(context: Context) {
        val dataStore = AgentDataStore(context.applicationContext)

        if (!dataStore.isEnrolled()) {
            Log.d(TAG, "Not enrolled — skipping boot actions")
            return
        }

        // Always restart the heartbeat service
        Log.i(TAG, "Enrolled — starting HeartbeatService")
        HeartbeatService.start(context)

        // If the last known status was LOCKED, show the lock screen immediately
        val status = dataStore.getDeviceStatus()
        if (status == DeviceStatus.LOCKED) {
            Log.w(TAG, "Device is LOCKED — launching LockActivity")
            val lockIntent = Intent(context, LockActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK   or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP  or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
            }
            context.startActivity(lockIntent)
        }
    }
}
