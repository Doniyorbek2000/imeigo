package uz.nasiyaguard.agent.fcm

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.runBlocking
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.service.HeartbeatService

/**
 * Firebase Cloud Messaging: makes a store command arrive at once instead of on the next
 * 5-minute heartbeat. Everything also works without it, only slower.
 */
class NasiyaFcmService : FirebaseMessagingService() {

    companion object {
        const val CHANNEL_COMMANDS = "nasiyaguard_commands"
        const val CHANNEL_HEARTBEAT = "nasiyaguard_heartbeat"

        fun createNotificationChannels(context: android.content.Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val nm = context.getSystemService(NotificationManager::class.java)

            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_COMMANDS,
                    context.getString(R.string.notification_channel_commands),
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = context.getString(R.string.notification_channel_commands_desc)
                }
            )

            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_HEARTBEAT,
                    context.getString(R.string.notification_channel_heartbeat),
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = context.getString(R.string.notification_channel_heartbeat_desc)
                }
            )
        }
    }

    private val dataStore by lazy { AgentDataStore(applicationContext) }

    // ── Token refresh ─────────────────────────────────────────────────────────

    /** The heartbeat sends a token the server has not seen yet. */
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        // Firebase stops the service when this returns, so the token must be stored by then.
        runBlocking {
            dataStore.saveFcmToken(token)
            if (dataStore.getEnrollmentCode() != null) {
                HeartbeatService.triggerImmediateHeartbeat(applicationContext)
            }
        }
    }

    // ── Message received ──────────────────────────────────────────────────────

    /**
     * A push only wakes the agent. The heartbeat reads the current status and the pending commands,
     * so a LOCK push that arrives late cannot lock a phone the store has already unlocked.
     */
    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        if (message.data["command"] == null) return
        HeartbeatService.triggerImmediateHeartbeat(applicationContext)
    }
}
