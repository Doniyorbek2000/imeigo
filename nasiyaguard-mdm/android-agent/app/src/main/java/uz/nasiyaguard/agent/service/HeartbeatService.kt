package uz.nasiyaguard.agent.service

import android.app.*
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.*
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.google.android.gms.location.*
import kotlinx.coroutines.*
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.data.model.MdmCommandType
import uz.nasiyaguard.agent.data.network.ApiClient
import uz.nasiyaguard.agent.data.repository.AgentRepository
import uz.nasiyaguard.agent.fcm.NasiyaFcmService
import uz.nasiyaguard.agent.receiver.MyDeviceAdminReceiver
import uz.nasiyaguard.agent.ui.LockActivity

/**
 * Foreground Service — the persistent heartbeat agent.
 *
 * Responsibilities:
 *   1. Run forever in the foreground (survives process death via restart sticky).
 *   2. Poll /api/device/status every HEARTBEAT_INTERVAL_MS (5 minutes).
 *   3. Read the GPS location before each poll (best-effort, coarse if fine fails).
 *   4. Execute any pending commands returned by the heartbeat response:
 *        LOCK          → DevicePolicyManager.lockNow() + LockActivity overlay
 *        UNLOCK        → dismiss lock + update DataStore
 *        SEND_REMINDER → show notification
 *        GET_LOCATION  → push an explicit location update immediately
 *   5. Acknowledge each executed command back to the server.
 *   6. Support IMMEDIATE_HEARTBEAT_ACTION for on-demand polls (from FCM token refresh).
 *
 * Battery optimisation:
 *   • Uses FusedLocationProviderClient with PRIORITY_BALANCED_POWER_ACCURACY.
 *   • Location is requested only once per heartbeat cycle, not continuously.
 *   • PARTIAL_WAKE_LOCK is released as soon as the network call completes.
 */
class HeartbeatService : Service() {

    companion object {
        private const val TAG = "HeartbeatService"

        /** 5-minute heartbeat interval */
        private const val HEARTBEAT_INTERVAL_MS = 5 * 60 * 1_000L

        /** Foreground notification ID */
        private const val NOTIF_ID_FOREGROUND = 1001

        /** Intent action to trigger an immediate (out-of-schedule) heartbeat */
        const val IMMEDIATE_HEARTBEAT_ACTION = "uz.nasiyaguard.agent.IMMEDIATE_HEARTBEAT"

        // ── Static factory helpers ────────────────────────────────────────────

        fun start(context: Context) {
            val intent = Intent(context, HeartbeatService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, HeartbeatService::class.java))
        }

        /** Ask the running service to do an immediate poll (called from FCM token refresh). */
        fun triggerImmediateHeartbeat(context: Context) {
            val intent = Intent(context, HeartbeatService::class.java).apply {
                action = IMMEDIATE_HEARTBEAT_ACTION
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }
    }

    // ── State ─────────────────────────────────────────────────────────────────

    private val serviceJob  = SupervisorJob()
    private val serviceScope = CoroutineScope(Dispatchers.IO + serviceJob)

    private lateinit var dataStore:   AgentDataStore
    private lateinit var repository:  AgentRepository
    private lateinit var fusedLocation: FusedLocationProviderClient
    private lateinit var dpm: DevicePolicyManager
    private lateinit var adminComponent: ComponentName

    private var heartbeatJob: Job? = null
    private var wakeLock: PowerManager.WakeLock? = null

    // ── Service lifecycle ─────────────────────────────────────────────────────

    override fun onCreate() {
        super.onCreate()
        dataStore      = AgentDataStore(applicationContext)
        repository     = AgentRepository(dataStore)
        fusedLocation  = LocationServices.getFusedLocationProviderClient(applicationContext)
        dpm            = getSystemService(DEVICE_POLICY_SERVICE) as DevicePolicyManager
        adminComponent = ComponentName(applicationContext, MyDeviceAdminReceiver::class.java)

        NasiyaFcmService.createNotificationChannels(applicationContext)
        startForegroundWithNotification()
        startHeartbeatLoop()
        Log.i(TAG, "HeartbeatService created")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Handle immediate heartbeat trigger from FCM token refresh or GET_LOCATION
        if (intent?.action == IMMEDIATE_HEARTBEAT_ACTION) {
            Log.d(TAG, "Immediate heartbeat triggered")
            serviceScope.launch { runHeartbeat() }
        }
        return START_STICKY   // OS restarts us if killed
    }

    override fun onDestroy() {
        super.onDestroy()
        heartbeatJob?.cancel()
        serviceJob.cancel()
        wakeLock?.release()
        Log.i(TAG, "HeartbeatService destroyed — will be restarted by OS")
    }

    override fun onBind(intent: Intent?): IBinder? = null

    // ── Foreground notification ───────────────────────────────────────────────

    private fun startForegroundWithNotification() {
        val notification = buildForegroundNotification()
        // Android 14 kills the app if it claims the location type without the location permission.
        val hasLocation = checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED
        val type = when {
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q -> 0
            hasLocation -> ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            else -> ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        }
        ServiceCompat.startForeground(this, NOTIF_ID_FOREGROUND, notification, type)
    }

    private fun buildForegroundNotification(): Notification {
        val openIntent = Intent(applicationContext, uz.nasiyaguard.agent.ui.MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            applicationContext, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(applicationContext, NasiyaFcmService.CHANNEL_HEARTBEAT)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(getString(R.string.notification_heartbeat_title))
            .setContentText(getString(R.string.notification_heartbeat_text))
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build()
    }

    // ── Heartbeat loop ────────────────────────────────────────────────────────

    private fun startHeartbeatLoop() {
        heartbeatJob = serviceScope.launch {
            // Run an immediate beat on startup, then loop on the interval
            runHeartbeat()
            while (isActive) {
                delay(HEARTBEAT_INTERVAL_MS)
                runHeartbeat()
            }
        }
    }

    private suspend fun runHeartbeat() {
        acquireWakeLock()
        try {
            val code = dataStore.getEnrollmentCode() ?: run {
                Log.d(TAG, "No enrollment code — skipping heartbeat")
                return
            }

            // Restore base URL in case process was restarted
            val serverUrl = dataStore.getServerUrl()
            if (serverUrl != null) ApiClient.updateBaseUrl(serverUrl)

            val battery  = getBatteryPercent()
            val location = getLastKnownLocation()

            val result = repository.sendHeartbeat(
                enrollmentCode = code,
                batteryPercent = battery,
                latitude       = location?.latitude,
                longitude      = location?.longitude
            )

            result.onSuccess { response ->
                Log.d(TAG, "Heartbeat OK — status=${response.status} " +
                    "pending=${response.pendingCommands.size}")
                processPendingCommands(code, response.pendingCommands)
            }.onFailure { error ->
                Log.w(TAG, "Heartbeat failed: ${error.message}")
            }
        } finally {
            releaseWakeLock()
        }
    }

    // ── Command processing ────────────────────────────────────────────────────

    private suspend fun processPendingCommands(
        enrollmentCode: String,
        commands: List<uz.nasiyaguard.agent.data.model.PendingCommand>
    ) {
        for (cmd in commands) {
            Log.i(TAG, "Executing command: ${cmd.command} (id=${cmd.id})")
            try {
                val type = MdmCommandType.valueOf(cmd.command)
                executeCommand(type, enrollmentCode, cmd.id)
            } catch (e: IllegalArgumentException) {
                Log.w(TAG, "Unknown command type: ${cmd.command}")
            }
        }
    }

    private suspend fun executeCommand(
        command: MdmCommandType,
        enrollmentCode: String,
        commandId: String
    ) {
        when (command) {
            MdmCommandType.LOCK -> {
                val lockMessage = dataStore.getLockMessage()
                performLock(lockMessage)
            }
            MdmCommandType.UNLOCK -> {
                performUnlock()
            }
            MdmCommandType.SEND_REMINDER -> {
                showReminderNotification()
            }
            MdmCommandType.GET_LOCATION -> {
                // Perform an immediate location push
                val location = getLastKnownLocation()
                repository.updateLocation(
                    enrollmentCode = enrollmentCode,
                    batteryPercent = getBatteryPercent(),
                    latitude       = location?.latitude,
                    longitude      = location?.longitude
                )
                // GET_LOCATION is acknowledged by the location update call itself
                return
            }
        }
        // Acknowledge all commands except GET_LOCATION (handled above)
        repository.acknowledgeCommand(enrollmentCode, commandId)
    }

    // ── Lock / Unlock ─────────────────────────────────────────────────────────

    private fun performLock(lockMessage: String?) {
        Log.w(TAG, "Locking device")

        // 1. Device Admin force-lock (most reliable)
        if (dpm.isAdminActive(adminComponent)) {
            dpm.lockNow()
        }

        // 2. Launch LockActivity overlay (works even without Device Admin)
        val intent = Intent(applicationContext, LockActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK  or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }
        applicationContext.startActivity(intent)
    }

    private fun performUnlock() {
        Log.i(TAG, "Unlocking device — DataStore already updated by heartbeat response")
        // DataStore was already updated in repository.sendHeartbeat → LockActivity finishes itself
        cancelLockNotification()
    }

    // ── Notifications ─────────────────────────────────────────────────────────

    private fun showReminderNotification() {
        val nm = getSystemService(NotificationManager::class.java)
        val notification = NotificationCompat.Builder(applicationContext, NasiyaFcmService.CHANNEL_COMMANDS)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(getString(R.string.notification_payment_reminder_title))
            .setContentText(getString(R.string.notification_payment_reminder_text, ""))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        nm.notify(2003, notification)
    }

    private fun cancelLockNotification() {
        getSystemService(NotificationManager::class.java).cancel(2001)
    }

    // ── Location helper ───────────────────────────────────────────────────────

    private suspend fun getLastKnownLocation(): Location? = withContext(Dispatchers.Main) {
        try {
            val task = fusedLocation.lastLocation
            // Await the Task using kotlinx-coroutines-play-services
            val location: Location? = task.awaitOrNull()
            location
        } catch (e: SecurityException) {
            Log.w(TAG, "Location permission denied: ${e.message}")
            null
        } catch (e: Exception) {
            Log.w(TAG, "Location unavailable: ${e.message}")
            null
        }
    }

    // ── Battery helper ────────────────────────────────────────────────────────

    private fun getBatteryPercent(): Int {
        val bm = getSystemService(BATTERY_SERVICE) as BatteryManager
        return bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).coerceIn(0, 100)
    }

    // ── Wake lock ─────────────────────────────────────────────────────────────

    private fun acquireWakeLock() {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "NasiyaGuard::HeartbeatWakeLock"
        ).apply { acquire(60_000L) }   // max 60s safety timeout
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }
}

// ── Extension: await() for Google Tasks ──────────────────────────────────────

private suspend fun <T> com.google.android.gms.tasks.Task<T>.awaitOrNull(): T? =
    kotlinx.coroutines.suspendCancellableCoroutine { cont ->
        addOnSuccessListener { result -> cont.resume(result) {} }
        addOnFailureListener { _ -> cont.resume(null) {} }
    }
