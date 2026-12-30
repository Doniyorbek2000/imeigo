package uz.nasiyaguard.agent.ui

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.View
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.snackbar.Snackbar
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.databinding.ActivityMainBinding
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.policy.AgentPolicy
import uz.nasiyaguard.agent.receiver.MyDeviceAdminReceiver
import uz.nasiyaguard.agent.service.HeartbeatService
import uz.nasiyaguard.agent.service.StoreLogo
import uz.nasiyaguard.agent.ui.viewmodel.EnrollViewModel
import uz.nasiyaguard.agent.ui.viewmodel.EnrollViewModelFactory
import uz.nasiyaguard.agent.util.ImeiUtil
import uz.nasiyaguard.agent.util.formatDateTime

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val viewModel: EnrollViewModel by viewModels {
        EnrollViewModelFactory(applicationContext)
    }

    /** Google's scanner screen: needs no camera permission and no other app. */
    private fun scanQr() {
        GmsBarcodeScanning.getClient(this).startScan()
            .addOnSuccessListener { onQrScanned(it.rawValue.orEmpty().trim()) }
            .addOnFailureListener { showError("QR skaner ochilmadi. Kodni qo'lda kiriting.") }
    }

    /** Either the plain code, or the dashboard's setup JSON with our values in its extras bundle. */
    private fun onQrScanned(raw: String) {
        if (raw.startsWith("ENC-")) {
            binding.etEnrollmentCode.setText(raw)
            return
        }
        val extras = try {
            JSONObject(raw).getJSONObject("android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE")
        } catch (e: JSONException) {
            showError("Bu do'kon panelidagi QR kod emas.")
            return
        }
        binding.etEnrollmentCode.setText(extras.optString("enrollment_code"))
        viewModel.saveProvisioningData(
            enrollmentCode = extras.optString("enrollment_code"),
            serverUrl      = extras.optString("server_url"),
            storeId        = extras.optString("store_id")
        )
    }

    // ── Device admin request launcher ─────────────────────────────────────────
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

        // Provisioned by QR but not bound yet: show the code so the seller can retry and see the error.
        lifecycleScope.launch {
            AgentDataStore(applicationContext).getEnrollmentCode()?.let { binding.etEnrollmentCode.setText(it) }
        }
    }

    /** Opened from Recents or the launcher while locked: the lock screen goes back on top. The debt shown is asked for anew. */
    override fun onResume() {
        super.onResume()
        lifecycleScope.launch {
            val dataStore = AgentDataStore(applicationContext)
            AgentPolicy(applicationContext).enforce(dataStore)
            if (dataStore.isEnrolled()) HeartbeatService.triggerImmediateHeartbeat(applicationContext)
        }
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
            AgentPolicy(this).applyManaged() // grants the permission the IMEI needs
            // Asked before the phone is bound: afterwards nobody at the counter would come back to it.
            if (askOverlayPermission()) return@setOnClickListener
            val imei = ImeiUtil.getImei(this)
            requestDeviceAdminIfNeeded {
                viewModel.enroll(code, imei)
            }
        }

        binding.btnScanQr.setOnClickListener {
            scanQr()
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
                    askConsentOnce()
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
            viewModel.lastSync.collectLatest { at ->
                binding.tvLastSync.text = getString(R.string.last_sync, at?.let(::formatDateTime) ?: "—")
            }
        }

        lifecycleScope.launch {
            viewModel.installment.collectLatest { binding.showInstallment(it) }
        }

        val dataStore = AgentDataStore(applicationContext)
        lifecycleScope.launch {
            dataStore.storeLogoFlow.collectLatest {
                val logo = withContext(Dispatchers.IO) { StoreLogo(applicationContext, dataStore).load() }
                if (logo == null) binding.imgStoreLogo.setImageResource(R.drawable.mdm_logo) else binding.imgStoreLogo.setImageBitmap(logo)
            }
        }
    }

    /** Phones set up by hand never went through the setup wizard's consent screen. */
    private suspend fun askConsentOnce() {
        val dataStore = AgentDataStore(applicationContext)
        if (AgentPolicy(this).isDeviceOwner) {
            if (!dataStore.isLocationAsked()) askLocationConsent {}
        } else if (dataStore.getDeviceStatus() != DeviceStatus.PAID_OFF && !askOverlayPermission()) {
            requestDeviceAdminIfNeeded {} // switched off in the settings: ask for it again
        }
    }

    /** Set up by hand (no Device Owner): without this permission Android does not let the lock screen come back. True when it had to ask. */
    private fun askOverlayPermission(): Boolean {
        if (AgentPolicy(this).isDeviceOwner || Settings.canDrawOverlays(this)) return false
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.overlay_title)
            .setMessage(R.string.overlay_message)
            .setNegativeButton(R.string.cancel, null)
            .setPositiveButton(R.string.settings) { _, _ ->
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.fromParts("package", packageName, null)))
            }
            .show()
        return true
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
                    getString(R.string.device_admin_description)
                )
            }
            requestDeviceAdmin.launch(intent)
        }
    }

    // ── Status UI ─────────────────────────────────────────────────────────────

    private fun updateStatusUi(status: DeviceStatus) {
        val label = when (status) {
            DeviceStatus.ACTIVE  -> getString(R.string.status_active)
            DeviceStatus.WARNING -> getString(R.string.status_warning)
            DeviceStatus.PAID_OFF -> getString(R.string.status_paid_off)
            DeviceStatus.LOCKED  -> getString(R.string.status_locked)
        }
        binding.tvEnrolledStatus.text = getString(R.string.status_line, label)
    }

    private fun showError(msg: String) {
        binding.tvError.visibility = View.VISIBLE
        binding.tvError.text = msg
        Snackbar.make(binding.root, msg, Snackbar.LENGTH_LONG).show()
    }
}
