package uz.nasiyaguard.agent.ui

import android.app.KeyguardManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.databinding.ActivityLockBinding

/**
 * Full-screen lock overlay shown when the server pushes status = LOCKED.
 *
 * Key design requirements:
 *  - Shows on top of the keyguard (lock screen), so the user sees it
 *    immediately on wake — not hidden behind Android's own PIN screen.
 *  - Cannot be dismissed via Back or Recents (all navigation intercepted).
 *  - Re-launches itself from HeartbeatService whenever the device is
 *    unlocked/rebooted until the status changes to ACTIVE or PAID_OFF.
 *  - Calls the store when the user taps the call button.
 */
class LockActivity : AppCompatActivity() {

    private lateinit var binding: ActivityLockBinding
    private lateinit var dataStore: AgentDataStore

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Show on top of keyguard / wake the screen
        applyWindowFlags()

        binding = ActivityLockBinding.inflate(layoutInflater)
        setContentView(binding.root)

        dataStore = AgentDataStore(applicationContext)

        populateLockMessage()
        setupButtons()
        observeStatusUnlock()
    }

    /** Intercept Back button — user must NOT be able to dismiss the lock screen. */
    @Deprecated("Still required for API < 33 back handling")
    override fun onBackPressed() {
        // Do nothing — intentionally swallow the event
    }

    /** Prevent task switching via recents — bring lock screen back to front. */
    override fun onPause() {
        super.onPause()
        // Re-launch ourselves if the status is still LOCKED
        lifecycleScope.launch {
            if (dataStore.getDeviceStatus() == DeviceStatus.LOCKED) {
                val intent = Intent(this@LockActivity, LockActivity::class.java).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                    )
                }
                startActivity(intent)
            }
        }
    }

    // ── Window flags (show above lock screen) ─────────────────────────────────

    private fun applyWindowFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }

        @Suppress("DEPRECATION")
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON       or
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD     or
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED     or
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON       or
            WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val km = getSystemService(KEYGUARD_SERVICE) as KeyguardManager
            km.requestDismissKeyguard(this, null)
        }
    }

    // ── Populate UI from DataStore ─────────────────────────────────────────────

    private fun populateLockMessage() {
        lifecycleScope.launch {
            val lockMessage = dataStore.getLockMessage()
            val storePhone  = dataStore.getStorePhone()

            // Format the message
            val displayMessage = if (!lockMessage.isNullOrBlank()) {
                lockMessage
            } else {
                getString(
                    R.string.lock_default_message,
                    storePhone ?: getString(R.string.app_name)
                )
            }
            binding.tvLockMessage.text = displayMessage

            // Show call / phone buttons only if we have a store phone
            if (!storePhone.isNullOrBlank()) {
                binding.layoutStorePhone.visibility = android.view.View.VISIBLE
                binding.tvStorePhone.text = storePhone
                binding.btnCallStore.visibility = android.view.View.VISIBLE
            }
        }
    }

    // ── Button handlers ───────────────────────────────────────────────────────

    private fun setupButtons() {
        // Call store button
        binding.btnCallStore.setOnClickListener {
            lifecycleScope.launch {
                val phone = dataStore.getStorePhone()
                if (!phone.isNullOrBlank()) {
                    dialPhone(phone)
                }
            }
        }

        // Payment button — open the web payment page or dial
        binding.btnPayment.setOnClickListener {
            lifecycleScope.launch {
                val phone = dataStore.getStorePhone()
                if (!phone.isNullOrBlank()) {
                    dialPhone(phone)
                }
            }
        }
    }

    private fun dialPhone(phone: String) {
        try {
            val intent = Intent(Intent.ACTION_CALL).apply {
                data = Uri.parse("tel:${phone.replace(" ", "")}")
            }
            startActivity(intent)
        } catch (e: Exception) {
            // If CALL_PHONE permission was denied, fall back to DIAL
            val intent = Intent(Intent.ACTION_DIAL).apply {
                data = Uri.parse("tel:${phone.replace(" ", "")}")
            }
            startActivity(intent)
        }
    }

    // ── Unlock: observe DataStore for status change ───────────────────────────

    /**
     * HeartbeatService updates DataStore when it receives ACTIVE or PAID_OFF
     * from the server. We watch it here and finish as soon as the lock is lifted.
     */
    private fun observeStatusUnlock() {
        lifecycleScope.launch {
            dataStore.deviceStatusFlow.collectLatest { status ->
                if (status == DeviceStatus.ACTIVE || status == DeviceStatus.PAID_OFF) {
                    finish()
                }
            }
        }
    }
}
