package uz.nasiyaguard.agent.service

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import uz.nasiyaguard.agent.BuildConfig
import uz.nasiyaguard.agent.data.network.ApiClient
import java.io.IOException

/**
 * Installs a newer agent from the store's server without asking anyone, which Android allows a Device Owner.
 * Android itself refuses an APK that is not signed with our key.
 */
class AgentUpdater(private val context: Context) {

    companion object {
        private const val TAG = "AgentUpdater"
        private const val RETRY_MS = 6 * 60 * 60 * 1_000L
        private const val INSTALL_REQUEST = 3001
    }

    private var lastAttempt = 0L

    suspend fun updateIfNewer(publishedVersion: Int?, serverUrl: String) {
        if (publishedVersion == null || publishedVersion <= BuildConfig.VERSION_CODE) return
        val now = System.currentTimeMillis()
        if (now - lastAttempt < RETRY_MS) return
        lastAttempt = now
        try {
            withContext(Dispatchers.IO) { downloadAndInstall("${serverUrl.trimEnd('/')}/api/agent/apk") }
            Log.i(TAG, "Installing version $publishedVersion")
        } catch (e: IOException) {
            Log.w(TAG, "Update failed: ${e.message}")
        }
    }

    private fun downloadAndInstall(url: String) {
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
            .apply { setAppPackageName(context.packageName) }
        val sessionId = installer.createSession(params)
        installer.openSession(sessionId).use { session ->
            try {
                ApiClient.http.newCall(Request.Builder().url(url).build()).execute().use { response ->
                    val body = response.body
                    if (!response.isSuccessful || body == null) throw IOException("HTTP ${response.code}")
                    session.openWrite("agent.apk", 0, body.contentLength()).use { out ->
                        body.byteStream().copyTo(out)
                        session.fsync(out)
                    }
                }
            } catch (e: IOException) {
                session.abandon()
                throw e
            }
            val done = PendingIntent.getBroadcast(
                context, INSTALL_REQUEST, Intent(context, UpdateResultReceiver::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            )
            session.commit(done.intentSender)
        }
    }
}

/** On success Android restarts the agent through MY_PACKAGE_REPLACED, so only failures arrive here. */
class UpdateResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_SUCCESS) return
        Log.e("AgentUpdater", "Install refused ($status): ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
    }
}
