package uz.nasiyaguard.agent.data.network

import android.util.Log
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import uz.nasiyaguard.agent.BuildConfig
import java.util.concurrent.TimeUnit

/**
 * Singleton Retrofit client. The base URL is dynamic — it comes from the
 * provisioning QR bundle ("server_url" key). Call [updateBaseUrl] once
 * the agent reads the enrollment code from storage, and again any time
 * the server URL changes.
 */
object ApiClient {

    private const val TAG = "ApiClient"
    private const val CONNECT_TIMEOUT_S = 15L
    private const val READ_TIMEOUT_S    = 30L
    private const val WRITE_TIMEOUT_S   = 30L

    private val loggingInterceptor = HttpLoggingInterceptor { message ->
        Log.d(TAG, message)
    }.apply {
        level = if (BuildConfig.DEBUG) {
            HttpLoggingInterceptor.Level.BODY
        } else {
            HttpLoggingInterceptor.Level.NONE
        }
    }

    private val okHttpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(CONNECT_TIMEOUT_S, TimeUnit.SECONDS)
        .readTimeout(READ_TIMEOUT_S, TimeUnit.SECONDS)
        .writeTimeout(WRITE_TIMEOUT_S, TimeUnit.SECONDS)
        .addInterceptor(loggingInterceptor)
        // Retry once on connection failure (e.g. brief Wi-Fi drop)
        .retryOnConnectionFailure(true)
        .build()

    /** For downloads: without the logger, which would read a whole APK into memory in debug builds. */
    val http: OkHttpClient by lazy {
        okHttpClient.newBuilder().apply { interceptors().clear() }.build()
    }

    @Volatile
    private var retrofit: Retrofit = buildRetrofit(BuildConfig.DEFAULT_SERVER_URL)

    @Volatile
    private var currentBaseUrl: String = BuildConfig.DEFAULT_SERVER_URL

    /** Lazily created service, rebuilt when base URL changes. */
    @Volatile
    var service: ApiService = retrofit.create(ApiService::class.java)
        private set

    /**
     * Call this when the enrollment code is loaded from DataStore and
     * we know the actual server URL for this installation.
     */
    fun updateBaseUrl(newUrl: String) {
        val normalised = newUrl.trimEnd('/') + "/"
        if (normalised == currentBaseUrl) return
        Log.i(TAG, "Updating base URL to: $normalised")
        currentBaseUrl = normalised
        retrofit = buildRetrofit(normalised)
        service = retrofit.create(ApiService::class.java)
    }

    private fun buildRetrofit(baseUrl: String): Retrofit {
        val normalised = baseUrl.trimEnd('/') + "/"
        return Retrofit.Builder()
            .baseUrl(normalised)
            .client(okHttpClient)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
    }
}
