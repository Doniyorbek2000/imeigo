package uz.nasiyaguard.agent.receiver

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.Intent
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.ui.ProvisioningActivity

/**
 * Device Admin Receiver — the cornerstone of NasiyaGuard's lock enforcement.
 *
 * When activated as a Device Admin the agent can:
 *   • Force-lock the screen via DevicePolicyManager.lockNow()
 *   • Prevent the user from removing the agent without store approval
 *   • (Device Owner only) Disable factory reset, uninstall, and silent APK install
 *
 * Activation flow:
 *   MainActivity launches ACTION_ADD_DEVICE_ADMIN intent → user taps "Activate"
 *   → onEnabled() fires → agent persists the flag → enrollment proceeds.
 *
 * Deactivation flow:
 *   User tries Settings → Apps → NasiyaGuard → Deactivate.
 *   onDisableRequested() fires first — we show a warning.
 *   onDisabled() fires after — we clear the flag (device can still be locked
 *   via SYSTEM_ALERT_WINDOW overlay if admin is re-activated).
 */
class MyDeviceAdminReceiver : DeviceAdminReceiver() {

    companion object {
        private const val TAG = "DeviceAdminReceiver"
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    // ── Activated ─────────────────────────────────────────────────────────────

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        Log.i(TAG, "Device Admin ENABLED")
        scope.launch {
            AgentDataStore(context.applicationContext).setDeviceAdminActive(true)
        }
    }

    // ── Provisioned as Device Owner (Android 11 and older; newer ones open ProvisioningActivity) ──

    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        super.onProfileProvisioningComplete(context, intent)
        context.startActivity(
            Intent(context, ProvisioningActivity::class.java)
                .setAction(DevicePolicyManager.ACTION_ADMIN_POLICY_COMPLIANCE)
                .putExtras(intent)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    // ── Deactivation requested (user initiated via Settings) ──────────────────

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        Log.w(TAG, "Device Admin disable REQUESTED by user")
        return context.getString(uz.nasiyaguard.agent.R.string.device_admin_disable_warning)
    }

    // ── Deactivated ───────────────────────────────────────────────────────────

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
        Log.w(TAG, "Device Admin DISABLED — lock enforcement reduced to overlay only")
        scope.launch {
            AgentDataStore(context.applicationContext).setDeviceAdminActive(false)
        }
    }

    // ── Password / lock events ────────────────────────────────────────────────

    override fun onPasswordFailed(context: Context, intent: Intent) {
        super.onPasswordFailed(context, intent)
        Log.d(TAG, "Password attempt FAILED")
    }

    override fun onPasswordSucceeded(context: Context, intent: Intent) {
        super.onPasswordSucceeded(context, intent)
        Log.d(TAG, "Password attempt SUCCEEDED")
    }

    override fun onLockTaskModeEntering(context: Context, intent: Intent, pkg: String) {
        super.onLockTaskModeEntering(context, intent, pkg)
        Log.d(TAG, "Lock task mode entering: $pkg")
    }

    override fun onLockTaskModeExiting(context: Context, intent: Intent) {
        super.onLockTaskModeExiting(context, intent)
        Log.d(TAG, "Lock task mode exiting")
    }
}
