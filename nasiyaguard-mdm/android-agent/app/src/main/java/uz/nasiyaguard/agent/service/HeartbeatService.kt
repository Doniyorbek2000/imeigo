package uz.nasiyaguard.agent.service

import android.app.*
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.location.Location
import android.net.ConnectivityManager
import android.net.Network
import android.os.*
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.*
import com.google.android.gms.tasks.Task
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.data.model.MdmCommandType
import uz.nasiyaguard.agent.data.model.PendingCommand
import uz.nasiyaguard.agent.data.network.ApiClient
import uz.nasiyaguard.agent.data.repository.AgentRepository
import uz.nasiyaguard.agent.fcm.NasiyaFcmService
import uz.nasiyaguard.agent.policy.AgentPolicy
import uz.nasiyaguard.agent.util.ImeiUtil
import uz.nasiyaguard.agent.util.formatSum
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * Foreground service: every 5 minutes (or at once after a push) asks the server for the status
 * and makes the phone match it.
 *
 * The status decides lock, unlock and release; commands are only acknowledged. So commands that
 * piled up while the phone was offline cannot replay an old lock.
 */
class HeartbeatService : Service() {

    companion object {
        private const val TAG = "HeartbeatService"

        /** 5-minute heartbeat interval */
        private const val HEARTBEAT_INTERVAL_MS = 5 * 60 * 1_000L

        private const val REMIND_DAYS_BEFORE = 3L
        private const val WAKE_BEAT_MIN_MS = 30_000L
        private const val LOCATION_TIMEOUT_MS = 20_000L

        /** Foreground notification ID */
        private const val NOTIF_ID_FOREGROUND = 1001

        /** Intent action to trigger an immediate (out-of-schedule) heartbeat */
        const val IMMEDIATE_HEARTBEAT_ACTION = "uz.nasiyaguard.agent.IMMEDIATE_HEARTBEAT"

        // ── Static factory helpers ────────────────────────────────────────────

        fun start(context: Context) {
            val intent = Intent(context, HeartbeatService::class.java)
            context.startForegroundService(intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, HeartbeatService::class.java))
        }

        /** Ask the running service to do an immediate poll (called from FCM token refresh). */
        fun triggerImmediateHeartbeat(context: Context) {
            val intent = Intent(context, HeartbeatService::class.java).apply {
                action = IMMEDIATE_HEARTBEAT_ACTION
            }
            context.startForegroundService(intent)
        }
    }

    // ── State ─────────────────────────────────────────────────────────────────

    private val serviceJob  = SupervisorJob()
    private val serviceScope = CoroutineScope(Dispatchers.IO + serviceJob)

    private lateinit var dataStore:   AgentDataStore
    private lateinit var repository:  AgentRepository
    private lateinit var fusedLocation: FusedLocationProviderClient
    private lateinit var policy: AgentPolicy
    private lateinit var updater: AgentUpdater
    private lateinit var storeLogo: StoreLogo
    private lateinit var connectivity: ConnectivityManager
    private val heartbeatLock = Mutex()

    @Volatile
    private var lastBeatAt = -WAKE_BEAT_MIN_MS

    private var heartbeatJob: Job? = null
    private var wakeLock: PowerManager.WakeLock? = null

    // ── Service lifecycle ─────────────────────────────────────────────────────

    override fun onCreate() {
        super.onCreate()
        dataStore      = AgentDataStore(applicationContext)
        repository     = AgentRepository(dataStore)
        fusedLocation  = LocationServices.getFusedLocationProviderClient(applicationContext)
        policy         = AgentPolicy(applicationContext)
        updater        = AgentUpdater(applicationContext)
        storeLogo      = StoreLogo(applicationContext, dataStore)
        connectivity   = getSystemService(ConnectivityManager::class.java)

        NasiyaFcmService.createNotificationChannels(applicationContext)
        startForegroundWithNotification()
        policy.applyManaged()
        startHeartbeatLoop()
        watchWakeUps()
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
        unregisterReceiver(screenReceiver)
        connectivity.unregisterNetworkCallback(networkCallback)
        serviceJob.cancel() // a running heartbeat releases its wake lock itself
        Log.i(TAG, "HeartbeatService destroyed")
    }

    override fun onBind(intent: Intent?): IBinder? = null

    // ── Foreground notification ───────────────────────────────────────────────

    private fun startForegroundWithNotification() {
        val notification = buildForegroundNotification()
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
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

    /**
     * Without waiting for the 5-minute timer: ask the server when the customer picks the phone up or the internet
     * comes back. This is what makes lock and unlock quick even where push does not work.
     */
    private fun watchWakeUps() {
        ContextCompat.registerReceiver(
            this, screenReceiver, IntentFilter(Intent.ACTION_SCREEN_ON), ContextCompat.RECEIVER_NOT_EXPORTED
        )
        connectivity.registerDefaultNetworkCallback(networkCallback)
    }

    private fun beatOnWakeUp() {
        if (SystemClock.elapsedRealtime() - lastBeatAt < WAKE_BEAT_MIN_MS) return
        serviceScope.launch { runHeartbeat() }
    }

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = beatOnWakeUp()
    }

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) = beatOnWakeUp()
    }

    /** One at a time: a push may ask for a heartbeat while the timed one is running. */
    private suspend fun runHeartbeat() = heartbeatLock.withLock {
        acquireWakeLock()
        try {
            lastBeatAt = SystemClock.elapsedRealtime()
            beat()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // One bad beat must not end the loop: the next one may bring the unlock.
            Log.e(TAG, "Heartbeat crashed", e)
        } finally {
            releaseWakeLock()
        }
    }

    private suspend fun beat() {
        val code = dataStore.getEnrollmentCode() ?: return
        dataStore.getServerUrl()?.let { ApiClient.updateBaseUrl(it) }

        // First without the network: the payment deadline may have passed while the phone was offline.
        policy.enforce(dataStore)
        remindIfDueSoon()

        if (!enrollIfNeeded(code)) return

        val location = if (dataStore.getDeviceStatus() == DeviceStatus.PAID_OFF) null else getLastKnownLocation()
        repository.sendHeartbeat(
            enrollmentCode = code,
            batteryPercent = getBatteryPercent(),
            latitude       = location?.latitude,
            longitude      = location?.longitude,
            isProtected    = policy.isProtected
        ).onSuccess { response ->
            policy.enforce(dataStore)
            storeLogo.sync(response.installment?.storeLogo)
            if (policy.isDeviceOwner) updater.updateIfNewer(response.agentVersion, dataStore.getServerUrl().orEmpty())
            processPendingCommands(code, response.pendingCommands)
            if (AgentPolicy.isReleaseDue(dataStore.getPaidOffSince(), System.currentTimeMillis())) releasePhone()
        }
    }

    /** Once a day from three days before the due day, also offline. */
    private suspend fun remindIfDueSoon() {
        val (dueAt, amount) = dataStore.getNextPayment() ?: return
        val today = LocalDate.now()
        val due = Instant.ofEpochMilli(dueAt).atZone(ZoneId.systemDefault()).toLocalDate()
        if (today.plusDays(REMIND_DAYS_BEFORE).isBefore(due) || !dataStore.claimReminder(today.toEpochDay())) return
        showReminderNotification()
        Log.i(TAG, "Reminder shown: $amount due $due")
    }

    /** Binds the phone to the store, and again when Firebase replaced the token. True once bound. */
    private suspend fun enrollIfNeeded(code: String): Boolean {
        val token = dataStore.getFcmToken()
        val enrolled = dataStore.isEnrolled()
        if (enrolled && token == dataStore.getSentFcmToken()) return true
        return repository.enroll(code, ImeiUtil.getImei(applicationContext), token).isSuccess || enrolled
    }

    private suspend fun releasePhone() {
        policy.release()
        storeLogo.clear()
        dataStore.clear()
        stopSelf()
    }

    // ── Command processing ────────────────────────────────────────────────────

    private suspend fun processPendingCommands(enrollmentCode: String, commands: List<PendingCommand>) {
        for (cmd in commands) {
            Log.i(TAG, "Command: ${cmd.command} (id=${cmd.id})")
            when (cmd.command) {
                MdmCommandType.LOCK.name, MdmCommandType.UNLOCK.name -> Unit // policy.enforce() already did it
                MdmCommandType.SEND_REMINDER.name -> showReminderNotification()
                MdmCommandType.GET_LOCATION.name -> {
                    // The server closes this command itself once coordinates arrive.
                    val location = getCurrentLocation() ?: continue
                    repository.updateLocation(
                        enrollmentCode = enrollmentCode,
                        batteryPercent = getBatteryPercent(),
                        latitude       = location.latitude,
                        longitude      = location.longitude
                    )
                    continue
                }
                else -> {
                    Log.w(TAG, "Unknown command type: ${cmd.command}")
                    continue
                }
            }
            repository.acknowledgeCommand(enrollmentCode, cmd.id)
        }
    }

    // ── Notifications ─────────────────────────────────────────────────────────

    private suspend fun showReminderNotification() {
        val text = dataStore.getNextPayment()?.let { (dueAt, amount) ->
            val due = Instant.ofEpochMilli(dueAt).atZone(ZoneId.systemDefault()).toLocalDate()
            val template = if (due.isBefore(LocalDate.now())) R.string.notification_payment_overdue_text else R.string.notification_payment_due_text
            getString(template, formatSum(amount), due.format(DateTimeFormatter.ofPattern("dd.MM.yyyy")))
        } ?: getString(R.string.notification_payment_reminder_text)
        val nm = getSystemService(NotificationManager::class.java)
        val notification = NotificationCompat.Builder(applicationContext, NasiyaFcmService.CHANNEL_COMMANDS)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(getString(R.string.notification_payment_reminder_title))
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        nm.notify(2003, notification)
    }

    // ── Location helper ───────────────────────────────────────────────────────

    private suspend fun getLastKnownLocation(): Location? = locationOrNull { fusedLocation.lastLocation }

    private suspend fun getCurrentLocation(): Location? = locationOrNull {
        fusedLocation.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, null)
    }

    /** Null when the customer did not agree to share location, it is switched off, or Play services are missing. */
    private suspend fun locationOrNull(request: () -> Task<Location?>): Location? = try {
        withTimeoutOrNull(LOCATION_TIMEOUT_MS) { request().await() }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w(TAG, "Location unavailable: ${e.message}")
        null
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
        ).apply {
            setReferenceCounted(false) // releasing after the timeout must not throw
            acquire(60_000L)   // max 60s safety timeout
        }
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }
}
