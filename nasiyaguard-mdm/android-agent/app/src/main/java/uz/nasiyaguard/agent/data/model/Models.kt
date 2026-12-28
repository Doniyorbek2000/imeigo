package uz.nasiyaguard.agent.data.model

import com.google.gson.annotations.SerializedName

// ─── Enums ────────────────────────────────────────────────────────────────────

enum class DeviceStatus {
    ACTIVE, WARNING, LOCKED, PAID_OFF
}

enum class DevicePlatform {
    ANDROID, IOS
}

enum class MdmCommandType {
    LOCK, UNLOCK, SEND_REMINDER, GET_LOCATION
}

// ─── Enrollment ───────────────────────────────────────────────────────────────

/**
 * Request body for POST /api/device/enroll
 * Android agent sends this once after provisioning.
 */
data class EnrollRequest(
    @SerializedName("enrollmentCode") val enrollmentCode: String,
    @SerializedName("imei")           val imei: String,
    @SerializedName("fcmToken")       val fcmToken: String?
)

/**
 * Response from POST /api/device/enroll
 */
data class EnrollResponse(
    @SerializedName("ok")             val ok: Boolean,
    @SerializedName("deviceId")       val deviceId: String?,
    @SerializedName("status")         val status: String?,        // DeviceStatus as string
    @SerializedName("lockMessage")    val lockMessage: String?,
    @SerializedName("storePhone")     val storePhone: String?     // for the "call the store" button
)

// ─── Heartbeat / Status ───────────────────────────────────────────────────────

/**
 * Response from GET /api/device/status?code=...&battery=...&lat=...&lon=...
 */
data class DeviceStatusResponse(
    @SerializedName("status")          val status: String,         // DeviceStatus as string
    @SerializedName("lockMessage")     val lockMessage: String?,
    @SerializedName("pendingCommands") val pendingCommands: List<PendingCommand>,
    /** ISO time after which an unpaid phone locks by itself; null when the store locks by hand. */
    @SerializedName("lockAt")          val lockAt: String? = null,
    @SerializedName("nextPayment")     val nextPayment: NextPayment? = null,
    @SerializedName("installment")     val installment: Installment? = null,
    /** Newest published agent; higher than ours means "update yourself". */
    @SerializedName("agentVersion")    val agentVersion: Int? = null
)

data class NextPayment(
    @SerializedName("dueDate") val dueDate: String,
    @SerializedName("amount")  val amount: Long
)

/** What the buyer bought on this phone and how it is being paid. Sums are so'm, dates are ISO times. */
data class Installment(
    @SerializedName("model")       val model: String,
    @SerializedName("storeName")   val storeName: String,
    @SerializedName("storePhone")  val storePhone: String,
    /** Path of the store's logo on the server; a new picture gets a new path. */
    @SerializedName("storeLogo")   val storeLogo: String?,
    @SerializedName("soldAt")      val soldAt: String,
    @SerializedName("price")       val price: Long,
    @SerializedName("downPayment") val downPayment: Long,
    @SerializedName("totalDebt")   val totalDebt: Long,
    @SerializedName("paidAmount")  val paidAmount: Long,
    @SerializedName("remaining")   val remaining: Long,
    @SerializedName("schedule")    val schedule: List<ScheduledPayment>
)

data class ScheduledPayment(
    @SerializedName("dueDate") val dueDate: String,
    @SerializedName("amount")  val amount: Long,
    @SerializedName("status")  val status: String,
    @SerializedName("paidAt")  val paidAt: String?
)

data class PendingCommand(
    @SerializedName("id")      val id: String,
    @SerializedName("command") val command: String    // MdmCommandType as string
)

/**
 * Request body for POST /api/device/status (command acknowledgement)
 */
data class AckCommandRequest(
    @SerializedName("code")      val code: String,
    @SerializedName("commandId") val commandId: String
)

data class AckCommandResponse(
    @SerializedName("ok") val ok: Boolean
)

// ─── Location ─────────────────────────────────────────────────────────────────

/**
 * Request body for POST /api/device/location
 */
data class LocationUpdateRequest(
    @SerializedName("enrollmentCode")  val enrollmentCode: String,
    @SerializedName("batteryPercent")  val batteryPercent: Int,
    @SerializedName("latitude")        val latitude: Double?,
    @SerializedName("longitude")       val longitude: Double?
)

data class LocationUpdateResponse(
    @SerializedName("ok") val ok: Boolean
)

// ─── Local Prefs snapshot ─────────────────────────────────────────────────────

/**
 * Everything the agent needs to remember between restarts.
 * Stored in DataStore<Preferences>.
 */
data class AgentPrefs(
    val enrollmentCode: String,
    val deviceId: String,
    val serverUrl: String,
    val status: DeviceStatus,
    val lockMessage: String?,
    val storePhone: String?
)
