package uz.nasiyaguard.agent.ui

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.os.Bundle
import android.os.PersistableBundle
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.policy.AgentPolicy
import uz.nasiyaguard.agent.service.HeartbeatService

/**
 * The two screens the Android setup wizard asks a device owner for (required from Android 12):
 * GET_PROVISIONING_MODE, then ADMIN_POLICY_COMPLIANCE. Older versions reach the second one
 * through MyDeviceAdminReceiver.onProfileProvisioningComplete.
 */
class ProvisioningActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        @Suppress("DEPRECATION") // the typed getter needs API 33
        val extras = intent.getParcelableExtra<PersistableBundle>(
            DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE
        )

        if (intent.action == DevicePolicyManager.ACTION_GET_PROVISIONING_MODE) {
            setResult(
                Activity.RESULT_OK,
                Intent()
                    .putExtra(
                        DevicePolicyManager.EXTRA_PROVISIONING_MODE,
                        DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE
                    )
                    .putExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE, extras)
            )
            finish()
            return
        }

        lifecycleScope.launch {
            val code = extras?.getString("enrollment_code")
            val serverUrl = extras?.getString("server_url")
            if (!code.isNullOrBlank() && !serverUrl.isNullOrBlank()) {
                AgentDataStore(applicationContext)
                    .saveProvisioningData(code, serverUrl, extras.getString("store_id").orEmpty())
            }
            AgentPolicy(applicationContext).applyManaged()
            // The service binds the phone to the store, and keeps trying if there is no internet yet.
            HeartbeatService.start(applicationContext)
            askLocationConsent {
                setResult(Activity.RESULT_OK)
                finish()
            }
        }
    }
}

/** The customer is told what the store can do, and location is shared only if they agree. */
fun AppCompatActivity.askLocationConsent(onAnswered: () -> Unit) {
    val store = AgentDataStore(applicationContext)
    fun answer(agreed: Boolean) {
        if (agreed) AgentPolicy(applicationContext).grantLocation()
        lifecycleScope.launch {
            store.setLocationAsked()
            onAnswered()
        }
    }
    AlertDialog.Builder(this)
        .setTitle(R.string.consent_title)
        .setMessage(R.string.consent_message)
        .setCancelable(false)
        .setPositiveButton(R.string.consent_agree) { _, _ -> answer(true) }
        .setNegativeButton(R.string.consent_decline) { _, _ -> answer(false) }
        .show()
}
