package uz.nasiyaguard.agent.ui.viewmodel

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.BuildConfig
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.DeviceStatus
import uz.nasiyaguard.agent.data.network.ApiClient
import uz.nasiyaguard.agent.data.repository.AgentRepository
import uz.nasiyaguard.agent.data.repository.EnrollException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private const val TAG = "EnrollViewModel"

class EnrollViewModel(context: Context) : ViewModel() {

    private val dataStore  = AgentDataStore(context.applicationContext)
    private val repository = AgentRepository(dataStore)

    // ── Exposed state flows ───────────────────────────────────────────────────

    private val _isLoading    = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    private val _lastSyncTime = MutableStateFlow("—")
    val lastSyncTime: StateFlow<String> = _lastSyncTime.asStateFlow()

    val isEnrolled:   StateFlow<Boolean>      = dataStore.isEnrolledFlow.stateIn(
        viewModelScope, SharingStarted.Eagerly, false
    )
    val deviceStatus: StateFlow<DeviceStatus> = dataStore.deviceStatusFlow.stateIn(
        viewModelScope, SharingStarted.Eagerly, DeviceStatus.ACTIVE
    )

    // ── Action held until Device Admin is granted ─────────────────────────────
    var pendingEnrollAction: (() -> Unit)? = null

    // ── Init ──────────────────────────────────────────────────────────────────

    init {
        // Restore API base URL if already enrolled
        viewModelScope.launch {
            val serverUrl = dataStore.getServerUrl()
            if (serverUrl != null) ApiClient.updateBaseUrl(serverUrl)
        }
    }

    // ── Provisioning from QR bundle ───────────────────────────────────────────

    fun saveProvisioningData(enrollmentCode: String, serverUrl: String, storeId: String) {
        viewModelScope.launch {
            dataStore.saveProvisioningData(enrollmentCode, serverUrl, storeId)
            ApiClient.updateBaseUrl(serverUrl)
        }
    }

    // ── Enrollment ────────────────────────────────────────────────────────────

    fun enroll(enrollmentCode: String, imei: String) {
        viewModelScope.launch {
            _isLoading.value    = true
            _errorMessage.value = null

            // Persist server URL from DataStore (may have been set by QR scan)
            val serverUrl = dataStore.getServerUrl()
            if (serverUrl != null) ApiClient.updateBaseUrl(serverUrl)

            // Persist the enrollment code if entered manually
            dataStore.saveProvisioningData(
                enrollmentCode = enrollmentCode,
                serverUrl      = serverUrl ?: BuildConfig.DEFAULT_SERVER_URL,
                storeId        = ""
            )

            val fcmToken = dataStore.getFcmToken()
            repository.enroll(enrollmentCode, imei, fcmToken)
                .onSuccess {
                    _lastSyncTime.value = now()
                    Log.i(TAG, "Enrollment successful, device: ${it.deviceId}")
                }
                .onFailure { error ->
                    _errorMessage.value = when (error) {
                        is EnrollException.NotFound     -> "Ro'yxatdan o'tkazish kodi topilmadi"
                        is EnrollException.ImeiMismatch -> "IMEI mos kelmadi. Bu qurilma uchun kod emas."
                        else                            -> "Xato: ${error.message}"
                    }
                    Log.e(TAG, "Enrollment failed", error)
                }

            _isLoading.value = false
        }
    }

    /** Called from MainActivity after Device Admin permission is granted. */
    fun onDeviceAdminGranted() {
        pendingEnrollAction?.invoke()
        pendingEnrollAction = null
    }

    /** Re-reads status from DataStore and opens lock screen if LOCKED. */
    fun checkLockStatus() {
        viewModelScope.launch {
            // Status is already exposed via deviceStatusFlow — no extra action needed
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private fun now(): String =
        SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
}

// ── Factory ───────────────────────────────────────────────────────────────────

class EnrollViewModelFactory(private val context: Context) : ViewModelProvider.Factory {
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        @Suppress("UNCHECKED_CAST")
        return EnrollViewModel(context) as T
    }
}
