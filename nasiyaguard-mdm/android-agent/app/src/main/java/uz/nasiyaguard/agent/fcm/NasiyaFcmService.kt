package uz.nasiyaguard.agent.fcm

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.data.model.MdmCommandType
import uz.nasiyaguard.agent.data.repository.AgentRepository
import uz.nasiyaguard.agent.service.HeartbeatService
import uz.nasiyaguard.agent.ui.LockActivity

/**
 * Firebase Cloud Messaging Service — handles instant server-to-device commands
 * without waiting for the next 5-minute heartbeat poll.
 *
 * Message data payload (sent from server via FCM Data Message):
 *   {
 *     "command": "LOCK" | "UNLOCK" | "SEND_REMINDER" | "GET_LOCATION",
 *     "lock_message": "...",    // only for LOCK
 *     "command_id": "clog_...", // CommandLog.id on the server
 *   }
 *
 * Flow:
 *   Server issues command → HeartbeatService or FCM delivers it.
 *   FCM path: NasiyaFcmService.onMessageReceived → executes command locally
 *   → acknowledges via POST /api/device/status.
 *
 * Token refresh:
 *   onNewToken() persists the new FCM token to DataStore.
 *   HeartbeatService will carry the new token on the next heartbeat
 *   (the server updates fcmToken in device.update).
 */
class NasiyaFcmService : FirebaseMessagingService() {

    companion object {
        private const val TAG = "NasiyaFcmService"

        const val CHANNEL_COMMANDS = "nasiyaguard_commands"
        const val CHANNEL_HEARTBEAT = "nasiyaguard_heartbeat"

        /** Notification IDs */
        private const val NOTIF_LOCK    = 2001
        private const val NOTIF_REMINDER = 2002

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

    private val scope     = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val dataStore by lazy { AgentDataStore(applicationContext) }
    private val repository by lazy { AgentRepository(dataStore) }

    // ── Token refresh ─────────────────────────────────────────────────────────

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.i(TAG, "FCM token refreshed")
        scope.launch {
            dataStore.saveFcmToken(token)
            // The next heartbeat will carry the new token to the server.
            // If the device is currently enrolled, trigger an immediate heartbeat.
            if (dataStore.isEnrolled()) {
                HeartbeatService.triggerImmediateHeartbeat(applicationContext)
            }
        }
    }

    // ── Message received ──────────────────────────────────────────────────────

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        Log.d(TAG, "FCM message received: ${message.data}")

        val data      = message.data
        val commandStr = data["command"] ?: run {
            Log.w(TAG, "FCM message has no 'command' key — ignoring")
            return
        }
        val commandId  = data["command_id"] ?: ""
        val lockMessage = data["lock_message"]

        val command = runCatching { MdmCommandType.valueOf(commandStr) }.getOrElse {
            Log.w(TAG, "Unknown command: $commandStr")
            return
        }

        scope.launch {
            executeCommand(command, commandId, lockMessage)
        }
    }

    // ── Command execution ─────────────────────────────────────────────────────

    private suspend fun executeCommand(
        command: MdmCommandType,
        commandId: String,
        lockMessage: String?
    ) {
        val enrollmentCode = dataStore.getEnrollmentCode() ?: run {
            Log.w(TAG, "No enrollment code in storage — cannot execute FCM command")
            return
        }

        when (command) {
            MdmCommandType.LOCK -> executeLock(lockMessage)
            MdmCommandType.UNLOCK -> executeUnlock()
            MdmCommandType.SEND_REMINDER -> sendReminderNotification(lockMessage)
            MdmCommandType.GET_LOCATION -> {
                // Trigger an immediate heartbeat which carries GPS coordinates
                HeartbeatService.triggerImmediateHeartbeat(applicationContext)
            }
        }

        // Acknowledge command to server (unless it was GET_LOCATION, handled by heartbeat)
        if (command != MdmCommandType.GET_LOCATION && commandId.isNotEmpty()) {
            repository.acknowledgeCommand(enrollmentCode, commandId)
        }
    }

    // ── LOCK ──────────────────────────────────────────────────────────────────

    private suspend fun executeLock(message: String?) {
        Log.w(TAG, "Executing LOCK command")

        // Persist new state
        dataStore.updateStatusFromHeartbeat(
            status      = DeviceStatus.LOCKED.name,
            lockMessage = message
        )

        // Show lock screen activity above everything
        val intent = Intent(applicationContext, LockActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK  or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }
        applicationContext.startActivity(intent)

        // Also show a notification (visible in notification shade before full screen kicks in)
        showLockNotification(message)
    }

    // ── UNLOCK ────────────────────────────────────────────────────────────────

    private suspend fun executeUnlock() {
        Log.i(TAG, "Executing UNLOCK command")
        dataStore.updateStatusFromHeartbeat(
            status      = DeviceStatus.ACTIVE.name,
            lockMessage = null
        )
        // LockActivity observes deviceStatusFlow and finishes itself
        cancelLockNotification()
    }

    // ── SEND_REMINDER ─────────────────────────────────────────────────────────

    private fun sendReminderNotification(message: String?) {
        val nm = getSystemService(NotificationManager::class.java)
        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_COMMANDS)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(getString(R.string.notification_payment_reminder_title))
            .setContentText(message ?: getString(R.string.notification_payment_reminder_text, ""))
            .setStyle(NotificationCompat.BigTextStyle().bigText(message ?: ""))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        nm.notify(NOTIF_REMINDER, notification)
    }

    // ── Notification helpers ──────────────────────────────────────────────────

    private fun showLockNotification(message: String?) {
        val lockIntent = Intent(applicationContext, LockActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext, 0, lockIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_COMMANDS)
            .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
            .setContentTitle(getString(R.string.notification_locked_title))
            .setContentText(getString(R.string.notification_locked_text))
            .setStyle(NotificationCompat.BigTextStyle().bigText(
                message ?: getString(R.string.notification_locked_text)
            ))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setFullScreenIntent(pendingIntent, true)
            .setOngoing(true)
            .setAutoCancel(false)
            .build()

        getSystemService(NotificationManager::class.java).notify(NOTIF_LOCK, notification)
    }

    private fun cancelLockNotification() {
        getSystemService(NotificationManager::class.java).cancel(NOTIF_LOCK)
    }
}
