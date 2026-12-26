package uz.nasiyaguard.agent.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.policy.AgentPolicy
import uz.nasiyaguard.agent.service.HeartbeatService

/**
 * After a restart or an app update: resume the heartbeat and, if the phone was locked, lock it
 * again at once from the stored status, without waiting for the network.
 */
class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val dataStore = AgentDataStore(context.applicationContext)
                if (dataStore.getEnrollmentCode() == null) return@launch
                AgentPolicy(context).enforce(dataStore)
                HeartbeatService.start(context)
            } finally {
                pending.finish()
            }
        }
    }
}
