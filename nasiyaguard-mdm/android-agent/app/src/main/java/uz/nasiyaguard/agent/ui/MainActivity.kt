package uz.nasiyaguard.agent.ui

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.telephony.TelephonyManager
import android.view.View
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.snackbar.Snackbar
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.databinding.ActivityMainBinding
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.receiver.MyDeviceAdminReceiver
import uz.nasiyaguard.agent.service.HeartbeatService
import uz.nasiyaguard.agent.ui.viewmodel.EnrollViewModel
import uz.nasiyaguard.agent.ui.viewmodel.EnrollViewModelFactory

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val viewModel: EnrollViewModel by viewModels {
        EnrollViewModelFactory(applicationContext)
    }

    // ── Device admin request launcher ─────────────────────────────────────────
    private val scanQr =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val code = result.data?.getStringExtra(QrScanActivity.EXTRA_ENROLLMENT_CODE)
            if (result.resultCode != RESULT_OK || code.isNullOrBlank()) return@registerForActivityResult
            binding.etEnrollmentCode.setText(code)
            val serverUrl = result.data?.getStringExtra(QrScanActivity.EXTRA_SERVER_URL)
            if (!serverUrl.isNullOrBlank()) {
                viewModel.saveProvisioningData(
                    enrollmentCode = code,
                    serverUrl      = serverUrl,
                    storeId        = result.data?.getStringExtra(QrScanActivity.EXTRA_STORE_ID) ?: ""
                )
            }
        }

    private val requestDeviceAdmin =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode == RESULT_OK) {
                // Admin activated — now run enrollment
                viewModel.onDeviceAdminGranted()
            } else {
                showError("Qurilma administrator ruxsati talab qilinadi.")
            }
        }

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    override fun onCreate(savedInstanceState: Bundle?) {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        setupClickListeners()
        observeViewModel()

        // Handle provisioning extras passed by Device Owner QR scan
        handleProvisioningExtras(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleProvisioningExtras(intent)
    }

    override fun onResume() {
        super.onResume()
        // If already enrolled and LOCKED → open LockActivity immediately
        viewModel.checkLockStatus()
    }

    // ── Intent extras (from Android Enterprise QR provisioning) ──────────────

    private fun handleProvisioningExtras(intent: Intent?) {
        val bundle = intent?.getBundleExtra(
            "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE"
        ) ?: return

        val serverUrl      = bundle.getString("server_url")  ?: return
        val storeId        = bundle.getString("store_id")    ?: return
        val enrollmentCode = bundle.getString("enrollment_code") ?: return

        viewModel.saveProvisioningData(
            enrollmentCode = enrollmentCode,
            serverUrl      = serverUrl,
            storeId        = storeId
        )
        // Pre-fill the text field so the user can confirm
        binding.etEnrollmentCode.setText(enrollmentCode)
    }

    // ── UI setup ──────────────────────────────────────────────────────────────

    private fun setupClickListeners() {
        binding.btnActivate.setOnClickListener {
            val code = binding.etEnrollmentCode.text?.toString()?.trim() ?: ""
            if (code.isBlank()) {
                binding.tilEnrollmentCode.error = "Kodni kiriting"
                return@setOnClickListener
            }
            binding.tilEnrollmentCode.error = null
            val imei = getDeviceImei()
            requestDeviceAdminIfNeeded {
                viewModel.enroll(code, imei)
            }
        }

        binding.btnScanQr.setOnClickListener {
            scanQr.launch(Intent(this, QrScanActivity::class.java))
        }
    }

    // ── ViewModel observation ─────────────────────────────────────────────────

    private fun observeViewModel() {
        // Loading state
        lifecycleScope.launch {
            viewModel.isLoading.collectLatest { loading ->
                binding.progressEnroll.visibility =
                    if (loading) View.VISIBLE else View.GONE
                binding.btnActivate.isEnabled = !loading
                binding.btnScanQr.isEnabled   = !loading
            }
        }

        // Error messages
        lifecycleScope.launch {
            viewModel.errorMessage.collectLatest { msg ->
                if (msg != null) showError(msg)
            }
        }

        // Enrollment complete — switch to enrolled layout
        lifecycleScope.launch {
            viewModel.isEnrolled.collectLatest { enrolled ->
                binding.layoutEnrollment.visibility =
                    if (enrolled) View.GONE else View.VISIBLE
                binding.layoutEnrolled.visibility =
                    if (enrolled) View.VISIBLE else View.GONE

                if (enrolled) {
                    // Start the persistent heartbeat foreground service
                    HeartbeatService.start(this@MainActivity)
                }
            }
        }

        // Device status — switch to LockActivity when LOCKED
        lifecycleScope.launch {
            viewModel.deviceStatus.collectLatest { status ->
                when (status) {
                    DeviceStatus.LOCKED -> openLockScreen()
                    else -> updateStatusUi(status)
                }
            }
        }

        // Last sync time for the enrolled status screen
        lifecycleScope.launch {
            viewModel.lastSyncTime.collectLatest { time ->
                binding.tvLastSync.text = "Oxirgi sinxronizatsiya: $time"
            }
        }
    }

    // ── Lock screen ───────────────────────────────────────────────────────────

    private fun openLockScreen() {
        val intent = Intent(this, LockActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        startActivity(intent)
        // Do NOT call finish() — MainActivity must stay in back-stack so the
        // system can return to it after unlock (via UNLOCK command flow)
    }

    // ── Device Admin permission ───────────────────────────────────────────────

    private fun requestDeviceAdminIfNeeded(onGranted: () -> Unit) {
        val dpm = getSystemService(DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val adminComponent = ComponentName(this, MyDeviceAdminReceiver::class.java)

        if (dpm.isAdminActive(adminComponent)) {
            onGranted()
        } else {
            // Store the pending action so the result launcher can invoke it
            viewModel.pendingEnrollAction = onGranted
            val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
                putExtra(
                    DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                    getString(uz.nasiyaguard.agent.R.string.device_admin_description)
                )
            }
            requestDeviceAdmin.launch(intent)
        }
    }

    // ── IMEI helper ───────────────────────────────────────────────────────────

    /**
     * Returns the device IMEI. On Android 10+ READ_PHONE_STATE is restricted
     * for non-system apps, so this returns an empty string on those devices
     * when the agent is not installed as Device Owner. The server validates
     * the IMEI against what the store entered, so if we can't read it we
     * pass empty string and let the server return IMEI_MISMATCH.
     */
    private fun getDeviceImei(): String {
        return try {
            val tm = getSystemService(TELEPHONY_SERVICE) as TelephonyManager
            @Suppress("HardwareIds")
            tm.imei ?: ""
        } catch (e: SecurityException) {
            ""
        }
    }

    // ── Status UI ─────────────────────────────────────────────────────────────

    private fun updateStatusUi(status: DeviceStatus) {
        val label = when (status) {
            DeviceStatus.ACTIVE  -> getString(uz.nasiyaguard.agent.R.string.status_active)
            DeviceStatus.WARNING -> getString(uz.nasiyaguard.agent.R.string.status_warning)
            DeviceStatus.PAID_OFF -> getString(uz.nasiyaguard.agent.R.string.status_paid_off)
            DeviceStatus.LOCKED  -> getString(uz.nasiyaguard.agent.R.string.status_locked)
        }
        binding.tvEnrolledStatus.text = "Holat: $label"
    }

    private fun showError(msg: String) {
        binding.tvError.visibility = View.VISIBLE
        binding.tvError.text = msg
        Snackbar.make(binding.root, msg, Snackbar.LENGTH_LONG).show()
    }
}
