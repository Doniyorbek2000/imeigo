package uz.nasiyaguard.agent.service

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Log
import kotlinx.coroutines.flow.first
import okhttp3.Request
import uz.nasiyaguard.agent.data.local.AgentDataStore
import uz.nasiyaguard.agent.data.network.ApiClient
import java.io.File
import java.io.IOException

private const val TAG = "StoreLogo"
private const val MAX_BYTES = 1_000_000L

/** The store's logo, kept in a file so the lock screen shows it without the internet too. */
class StoreLogo(context: Context, private val dataStore: AgentDataStore) {
    private val file = File(context.filesDir, "store_logo.png")

    fun load(): Bitmap? = if (file.exists()) BitmapFactory.decodeFile(file.path) else null

    /** Downloads the logo when the store has a new one. A failure is tried again with the next heartbeat. */
    suspend fun sync(path: String?) {
        if (path == dataStore.storeLogoFlow.first() && (path == null || file.exists())) return
        if (path == null) return clear()
        val server = dataStore.getServerUrl() ?: return
        try {
            ApiClient.http.newCall(Request.Builder().url(server.trimEnd('/') + path).build()).execute().use { response ->
                val body = response.body
                if (!response.isSuccessful || body == null || body.contentLength() > MAX_BYTES) {
                    throw IOException("HTTP ${response.code}, ${body?.contentLength()} bytes")
                }
                val fresh = File(file.path + ".new")
                fresh.writeBytes(body.bytes())
                if (!fresh.renameTo(file)) throw IOException("Could not save the logo")
            }
            dataStore.setStoreLogo(path)
        } catch (e: IOException) {
            Log.w(TAG, "Logo not downloaded: ${e.message}")
        }
    }

    suspend fun clear() {
        file.delete()
        dataStore.setStoreLogo(null)
    }
}
