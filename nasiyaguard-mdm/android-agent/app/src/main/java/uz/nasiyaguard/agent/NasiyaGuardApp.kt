package uz.nasiyaguard.agent

import android.app.Application
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.network.ApiClient
import uz.nasiyaguard.agent.fcm.NasiyaFcmService
import uz.nasiyaguard.agent.service.HeartbeatService

/**
 * Application class — global one-time initialisation.
 *
 * Tasks:
 *   1. Create FCM notification channels early (required before any notification fires).
 *   2. Restore the saved server URL into ApiClient so every network call after
 *      a process restart goes to the right host.
 *   3. If the device is already enrolled, restart HeartbeatService
 *      (covers the case where the OS killed the process without a reboot,
 *       so BootReceiver didn't fire).
 */
class NasiyaGuardApp : Application() {

    companion object {
        private const val TAG = "NasiyaGuardApp"
    }

    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        Log.i(TAG, "Application starting")

        // 1. Notification channels (safe to call multiple times)
        NasiyaFcmService.createNotificationChannels(applicationContext)

        // 2. Restore API base URL + restart HeartbeatService if enrolled
        appScope.launch {
            val dataStore = AgentDataStore(applicationContext)
            val serverUrl = dataStore.getServerUrl()
            if (serverUrl != null) {
                ApiClient.updateBaseUrl(serverUrl)
                Log.d(TAG, "Restored server URL: $serverUrl")
            }

            // Also when the code is saved but not accepted yet: the service retries the enrollment.
            if (dataStore.getEnrollmentCode() != null) {
                Log.i(TAG, "Has an enrollment code — ensuring HeartbeatService is running")
                HeartbeatService.start(applicationContext)
            }
        }
    }
}
