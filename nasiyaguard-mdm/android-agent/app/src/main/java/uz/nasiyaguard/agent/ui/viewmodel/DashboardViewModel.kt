package uz.nasiyaguard.agent.ui.viewmodel

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.model.AgentPrefs
import uz.nasiyaguard.agent.data.model.DeviceStatus

/**
 * ViewModel for the enrolled device dashboard — the screen shown after
 * successful enrollment. Surfaces read-only state from DataStore so the
 * UI only needs to observe these flows and never touches DataStore directly.
 *
 * All writes still happen through HeartbeatService / FCM which update
 * DataStore, and those changes propagate here automatically.
 */
class DashboardViewModel(context: Context) : ViewModel() {

    private val dataStore = AgentDataStore(context.applicationContext)

    // ── Exposed state ─────────────────────────────────────────────────────────

    /** Current device status (ACTIVE / WARNING / LOCKED / PAID_OFF). */
    val deviceStatus: StateFlow<DeviceStatus> = dataStore.deviceStatusFlow
        .stateIn(viewModelScope, SharingStarted.Eagerly, DeviceStatus.ACTIVE)

    /** Lock message from the last LOCK command (null when not locked). */
    val lockMessage: StateFlow<String?> = dataStore.lockMessageFlow
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    /** Whether the agent is enrolled. */
    val isEnrolled: StateFlow<Boolean> = dataStore.isEnrolledFlow
        .stateIn(viewModelScope, SharingStarted.Eagerly, false)

    /** Complete agent prefs snapshot — emits null until enrollment is confirmed. */
    private val _agentPrefs = MutableStateFlow<AgentPrefs?>(null)
    val agentPrefs: StateFlow<AgentPrefs?> = _agentPrefs.asStateFlow()

    // ── Status display label ──────────────────────────────────────────────────

    val statusLabel: StateFlow<String> = deviceStatus
        .map { status ->
            when (status) {
                DeviceStatus.ACTIVE   -> "✅ Faol"
                DeviceStatus.WARNING  -> "⚠️ Ogohlantirish"
                DeviceStatus.LOCKED   -> "🔴 Bloklangan"
                DeviceStatus.PAID_OFF -> "✅ To'langan"
            }
        }
        .stateIn(viewModelScope, SharingStarted.Lazily, "✅ Faol")

    // ── Init ──────────────────────────────────────────────────────────────────

    init {
        viewModelScope.launch {
            _agentPrefs.value = dataStore.getAgentPrefs()
        }
    }

    /** Reload prefs snapshot (call after enrollment completes). */
    fun refreshPrefs() {
        viewModelScope.launch {
            _agentPrefs.value = dataStore.getAgentPrefs()
        }
    }
}

// ── Factory ───────────────────────────────────────────────────────────────────

class DashboardViewModelFactory(private val context: Context) : ViewModelProvider.Factory {
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        @Suppress("UNCHECKED_CAST")
        return DashboardViewModel(context) as T
    }
}
