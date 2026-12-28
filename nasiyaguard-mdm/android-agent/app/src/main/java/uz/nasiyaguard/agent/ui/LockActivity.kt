package uz.nasiyaguard.agent.ui

import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.app.KeyguardManager
import android.content.Intent
import android.os.Bundle
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.View
import android.view.WindowManager
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.databinding.ActivityLockBinding
import uz.nasiyaguard.agent.policy.AgentPolicy
import uz.nasiyaguard.agent.service.HeartbeatService
import uz.nasiyaguard.agent.service.StoreLogo
import uz.nasiyaguard.agent.util.formatSum

/**
 * Full-screen lock shown while the server status is LOCKED.
 *
 * On a Device Owner phone it runs in lock task mode: Android itself blocks Home, Recents and other
 * apps. Without Device Owner it can only bring itself back to the front.
 * Calls (112 and the store) and network settings always stay reachable.
 */
class LockActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "LockActivity"
        private const val ECHO_MS = 1_000L
        private const val RETURN_RETRY_MS = 3_000L

        /** Time to dial a number or to join a Wi-Fi network before the lock screen comes back. */
        private const val OUTSIDE_MS = 120_000L
        private const val EMERGENCY_NUMBER = "112"

        /** True while the lock screen is in front, so a heartbeat does not restart it. */
        @Volatile
        var isShowing = false
            private set
    }

    private lateinit var binding: ActivityLockBinding
    private lateinit var dataStore: AgentDataStore

    /** The customer opened a call or network settings from here: do not cover it. */
    private var isLeavingOnPurpose = false
    private var returnJob: Job? = null
    private var returnedAt = -ECHO_MS

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON)

        binding = ActivityLockBinding.inflate(layoutInflater)
        setContentView(binding.root)
        dataStore = AgentDataStore(applicationContext)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = Unit // Back must not close the lock screen
        })
        setupButtons()
        observeState()
    }

    override fun onResume() {
        super.onResume()
        isShowing = true
        isLeavingOnPurpose = false
        returnJob?.cancel()
        enterLockTask()
    }

    override fun onPause() {
        super.onPause()
        isShowing = false
        if (isFinishing || isLockTaskPermitted()) return
        returnJob?.cancel()
        val isEcho = SystemClock.elapsedRealtime() - returnedAt < ECHO_MS
        returnJob = lifecycleScope.launch { returnToFront(if (isLeavingOnPurpose) OUTSIDE_MS else if (isEcho) ECHO_MS else 0) }
    }

    /**
     * Without lock task mode Home and Recents work, so the lock screen comes back by itself: at once, while Android
     * still lets the app open a screen. Opening it again pauses it for a moment (over the phone's PIN screen always);
     * answering that echo at once made an endless loop in which no button worked.
     */
    private suspend fun returnToFront(after: Long) {
        delay(after)
        while (dataStore.isLocked()) {
            if (getSystemService(PowerManager::class.java).isInteractive && !AgentPolicy.isInCall(this)) {
                returnedAt = SystemClock.elapsedRealtime()
                startActivity(
                    Intent(this, LockActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                )
            }
            delay(RETURN_RETRY_MS)
        }
    }

    private fun isLockTaskPermitted() =
        getSystemService(DevicePolicyManager::class.java).isLockTaskPermitted(packageName)

    private fun enterLockTask() {
        val state = getSystemService(ActivityManager::class.java).lockTaskModeState
        if (!isLockTaskPermitted() || state == ActivityManager.LOCK_TASK_MODE_LOCKED) return
        try {
            startLockTask()
        } catch (e: IllegalArgumentException) {
            // Not in front yet (screen turning on); the next onResume tries again.
            Log.w(TAG, "Lock task mode not started: ${e.message}")
        }
    }

    private fun observeState() {
        lifecycleScope.launch {
            dataStore.isLockedFlow.collectLatest { isLocked ->
                if (isLocked) return@collectLatest
                AgentPolicy(applicationContext).enforce(dataStore) // give Home back before leaving
                finishAndRemoveTask()
            }
        }
        lifecycleScope.launch {
            dataStore.installmentFlow.collectLatest { installment ->
                binding.tvLockStore.text = installment?.storeName
                binding.tvLockStore.visibility = if (installment?.storeName.isNullOrBlank()) View.GONE else View.VISIBLE
            }
        }
        lifecycleScope.launch {
            dataStore.storeLogoFlow.collectLatest {
                val logo = withContext(Dispatchers.IO) { StoreLogo(applicationContext, dataStore).load() }
                binding.imgLockStore.setImageBitmap(logo)
                binding.imgLockStore.visibility = if (logo == null) View.GONE else View.VISIBLE
                binding.imgLock.visibility = if (logo == null) View.VISIBLE else View.GONE // the buttons stay higher up
            }
        }
        lifecycleScope.launch {
            val storePhone = dataStore.getStorePhone()
            if (!storePhone.isNullOrBlank()) {
                binding.layoutStorePhone.visibility = View.VISIBLE
                binding.tvStorePhone.text = storePhone
                binding.btnCallStore.visibility = View.VISIBLE
                binding.btnCallStore.setOnClickListener { openOutside(dialIntent(storePhone)) }
            }
            dataStore.lockMessageFlow.collectLatest { message ->
                val amount = dataStore.getNextPayment()?.second
                binding.tvAmountDue.visibility = if (amount == null) View.GONE else View.VISIBLE
                if (amount != null) binding.tvAmountDue.text = getString(R.string.lock_amount_due, formatSum(amount))
                binding.tvLockMessage.text = message?.takeIf { it.isNotBlank() }
                    ?: getString(R.string.lock_default_message, storePhone ?: getString(R.string.app_name))
            }
        }
    }

    private fun setupButtons() {
        binding.btnPayment.setOnClickListener {
            HeartbeatService.triggerImmediateHeartbeat(applicationContext)
            binding.tvCheckHint.visibility = View.VISIBLE
        }
        binding.btnNetwork.setOnClickListener { openOutside(Intent(Settings.ACTION_WIRELESS_SETTINGS)) }
        binding.btnDial.setOnClickListener { openOutside(Intent(Intent.ACTION_DIAL)) }
        binding.btnEmergency.setOnClickListener { openOutside(dialIntent(EMERGENCY_NUMBER)) }
    }

    private fun openOutside(intent: Intent) {
        isLeavingOnPurpose = true
        val keyguard = getSystemService(KeyguardManager::class.java)
        if (!keyguard.isKeyguardLocked) return startOutside(intent)
        // Over the phone's own PIN screen nothing else can open until the PIN is entered.
        keyguard.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
            override fun onDismissSucceeded() = startOutside(intent)
            override fun onDismissCancelled() { isLeavingOnPurpose = false }
            override fun onDismissError() { isLeavingOnPurpose = false }
        })
    }

    private fun startOutside(intent: Intent) {
        isLeavingOnPurpose = true
        try {
            startActivity(intent)
        } catch (e: RuntimeException) { // no such app, or it is not allowed in lock task mode
            isLeavingOnPurpose = false
            Log.e(TAG, "Could not open ${intent.action}", e)
        }
    }
}
