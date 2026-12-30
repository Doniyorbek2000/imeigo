package uz.nasiyaguard.agent.policy

import android.Manifest
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.AudioManager
import android.os.Build
import android.os.UserManager
import android.provider.Settings
import android.telecom.TelecomManager
import android.util.Log
import uz.nasiyaguard.agent.BuildConfig
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.receiver.MyDeviceAdminReceiver
import uz.nasiyaguard.agent.ui.LockActivity

/**
 * Everything the agent enforces on the phone. All of it needs Device Owner (QR provisioning);
 * with plain Device Admin only the lock screen itself is available.
 */
class AgentPolicy(context: Context) {

    companion object {
        private const val TAG = "AgentPolicy"

        /** The store can still undo a payment marked by mistake; after this the phone is free for good. */
        const val RELEASE_GRACE_MS = 24 * 60 * 60 * 1_000L

        private val MANAGED_RESTRICTIONS = listOf(
            UserManager.DISALLOW_FACTORY_RESET,
            UserManager.DISALLOW_SAFE_BOOT,
            UserManager.DISALLOW_ADD_USER,
            UserManager.DISALLOW_CONFIG_DATE_TIME // a wrong clock would postpone the payment deadline
        )

        // Background location can only be granted after the foreground one, so the order matters.
        private val LOCATION_PERMISSIONS = listOfNotNull(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.ACCESS_BACKGROUND_LOCATION.takeIf { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }
        )

        private val BASE_PERMISSIONS = listOfNotNull(
            Manifest.permission.READ_PHONE_STATE,
            Manifest.permission.CALL_PHONE,
            Manifest.permission.POST_NOTIFICATIONS.takeIf { Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU }
        )

        /** Ringing or talking on the phone network. Calls stay possible on a locked phone. */
        fun isInCall(context: Context): Boolean =
            context.getSystemService(AudioManager::class.java).mode.let { it == AudioManager.MODE_RINGTONE || it == AudioManager.MODE_IN_CALL }

        fun isReleaseDue(paidOffSince: Long?, now: Long): Boolean =
            paidOffSince != null && now - paidOffSince >= RELEASE_GRACE_MS
    }

    private val app = context.applicationContext
    private val dpm = app.getSystemService(DevicePolicyManager::class.java)
    private val admin = ComponentName(app, MyDeviceAdminReceiver::class.java)

    val isDeviceOwner: Boolean get() = dpm.isDeviceOwnerApp(app.packageName)

    /** Whether the lock screen can hold: set up by hand it needs the overlay permission, and the admin keeps the agent installed. */
    val isProtected: Boolean get() = isDeviceOwner || (Settings.canDrawOverlays(app) && dpm.isAdminActive(admin))

    /** Safe to repeat: called at provisioning and again whenever the service starts. */
    fun applyManaged() {
        if (!isDeviceOwner) return
        MANAGED_RESTRICTIONS.forEach { dpm.addUserRestriction(admin, it) }
        // The customer cannot set the clock, so the network must (a new SIM or a trip changes the zone too).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            dpm.setAutoTimeEnabled(admin, true)
            dpm.setAutoTimeZoneEnabled(admin, true)
        } else {
            dpm.setGlobalSetting(admin, Settings.Global.AUTO_TIME, "1")
            dpm.setGlobalSetting(admin, Settings.Global.AUTO_TIME_ZONE, "1")
        }
        BASE_PERMISSIONS.forEach { grant(it, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED) }
    }

    /** Only after the customer agreed on the consent screen. */
    fun grantLocation() {
        if (!isDeviceOwner) return
        LOCATION_PERMISSIONS.forEach { grant(it, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED) }
    }

    /** Makes the phone match the stored status, whoever changed it (heartbeat, boot, app start). */
    suspend fun enforce(store: AgentDataStore) {
        if (store.isLocked()) lock() else unlock()
    }

    private fun lock() {
        if (isDeviceOwner) {
            dpm.setLockTaskPackages(admin, lockTaskPackages())
            // Keep the customer's own PIN and the power menu working while the kiosk is on.
            dpm.setLockTaskFeatures(
                admin,
                DevicePolicyManager.LOCK_TASK_FEATURE_KEYGUARD or DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS
            )
            setLockAsHome(true)
            // The network settings are reachable from the lock screen; adb must not be a way out of it.
            if (!BuildConfig.DEBUG) dpm.addUserRestriction(admin, UserManager.DISALLOW_DEBUGGING_FEATURES)
        }
        if (LockActivity.isShowing || isInCall(app)) return // a call is never covered; the next heartbeat locks
        app.startActivity(
            Intent(app, LockActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        )
    }

    /** Emptying the allowlist makes Android itself end lock task mode, even if LockActivity is gone. */
    private fun unlock() {
        if (!isDeviceOwner) return
        dpm.setLockTaskPackages(admin, emptyArray())
        setLockAsHome(false)
        dpm.clearUserRestriction(admin, UserManager.DISALLOW_DEBUGGING_FEATURES)
    }

    /**
     * While locked, the lock screen is the Home screen: a restarted phone opens straight into it,
     * long before BOOT_COMPLETED reaches the agent.
     */
    private fun setLockAsHome(enabled: Boolean) {
        val lockHome = ComponentName(app.packageName, "uz.nasiyaguard.agent.ui.LockHome")
        app.packageManager.setComponentEnabledSetting(
            lockHome,
            if (enabled) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
        )
        dpm.clearPackagePersistentPreferredActivities(admin, app.packageName)
        if (!enabled) return
        val home = IntentFilter(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addCategory(Intent.CATEGORY_DEFAULT)
        }
        dpm.addPersistentPreferredActivity(admin, home, lockHome)
    }

    /** Paid in full: give the phone back completely. Management cannot return without a factory reset. */
    fun release() {
        if (isDeviceOwner) {
            unlock()
            MANAGED_RESTRICTIONS.forEach { dpm.clearUserRestriction(admin, it) }
            (LOCATION_PERMISSIONS + BASE_PERMISSIONS).forEach {
                grant(it, DevicePolicyManager.PERMISSION_GRANT_STATE_DEFAULT)
            }
            @Suppress("DEPRECATION") // still the only way for an owner to step down without wiping the phone
            dpm.clearDeviceOwnerApp(app.packageName)
        }
        if (dpm.isAdminActive(admin)) dpm.removeActiveAdmin(admin)
        Log.i(TAG, "Phone released")
    }

    private fun grant(permission: String, state: Int) {
        if (!dpm.setPermissionGrantState(admin, app.packageName, permission, state)) {
            Log.w(TAG, "Could not set $permission to $state")
        }
    }

    /** Own app, calls (112 and the store must stay reachable) and network settings (no internet = no unlock). */
    private fun lockTaskPackages(): Array<String> = listOfNotNull(
        app.packageName,
        app.getSystemService(TelecomManager::class.java)?.defaultDialerPackage,
        "com.android.phone",
        "com.android.server.telecom",
        Intent(Settings.ACTION_WIRELESS_SETTINGS).resolveActivity(app.packageManager)?.packageName
    ).distinct().toTypedArray()
}
