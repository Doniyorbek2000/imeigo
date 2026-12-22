package uz.nasiyaguard.agent.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.material.appbar.MaterialToolbar
import uz.nasiyaguard.agent.R

/**
 * Camera-based QR code scanner used to read the provisioning QR generated
 * by /api/provisioning/qr.
 *
 * The QR payload is a JSON object with:
 *   { "server_url": "...", "store_id": "...", "enrollment_code": "ENC-..." }
 *
 * On a successful scan the enrollment code is passed back to MainActivity
 * via an Activity result.
 *
 * NOTE: This uses Android's built-in MLKit Barcode Scanning through
 * com.google.android.gms:play-services-code-scanner — zero extra APK size
 * because the ML model is hosted by Google Play Services.
 *
 * If you prefer a pure offline scanner, replace the GmsBarcodeScanner call
 * below with CameraX + ML Kit bundled barcode scanning.
 */
class QrScanActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_ENROLLMENT_CODE = "enrollment_code"
        const val EXTRA_SERVER_URL      = "server_url"
        const val EXTRA_STORE_ID        = "store_id"
        private const val REQUEST_QR = 101
    }

    private val requestCamera =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) startScanner()
            else {
                Toast.makeText(this,
                    "Kamera ruxsati kerak. Sozlamalarda yoqing.",
                    Toast.LENGTH_LONG).show()
                finish()
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Minimal layout — just an instruction text, the scanner is a full-screen overlay
        setContentView(R.layout.activity_qr_scan)

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            startScanner()
        } else {
            requestCamera.launch(Manifest.permission.CAMERA)
        }
    }

    private fun startScanner() {
        // Use Google Play Services GMS Barcode Scanner (no on-device ML model needed)
        // Requires: implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
        // For simplicity, we implement a basic intent-based approach here.
        // Replace this block with your preferred QR library (ZXing / ML Kit / CameraX).
        try {
            // Try to use Google's built-in code scanner via intent
            val intent = Intent("com.google.zxing.client.android.SCAN").apply {
                putExtra("SCAN_MODE", "QR_CODE_MODE")
            }
            @Suppress("DEPRECATION")
            startActivityForResult(intent, REQUEST_QR)
        } catch (e: Exception) {
            // ZXing not installed — show manual entry fallback
            Toast.makeText(this,
                "QR skaner topilmadi. Kodni qo'lda kiriting.",
                Toast.LENGTH_LONG).show()
            finish()
        }
    }

    @Deprecated("Deprecated in Java", ReplaceWith("registerForActivityResult"))
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_QR && resultCode == RESULT_OK) {
            val rawValue = data?.getStringExtra("SCAN_RESULT") ?: return
            parseQrPayload(rawValue)
        } else {
            finish()
        }
    }

    /**
     * The QR either contains:
     *  (a) A JSON bundle: {"server_url":"...","store_id":"...","enrollment_code":"ENC-..."}
     *  (b) Plain enrollment code: ENC-XXXXXXXXXXXX
     */
    private fun parseQrPayload(raw: String) {
        val trimmed = raw.trim()
        if (trimmed.startsWith("ENC-")) {
            // Plain enrollment code
            val result = Intent().apply {
                putExtra(EXTRA_ENROLLMENT_CODE, trimmed)
            }
            setResult(RESULT_OK, result)
            finish()
            return
        }

        try {
            // The dashboard QR is the Android setup JSON: our values sit in its extras bundle.
            val root = org.json.JSONObject(trimmed)
            val json = root.optJSONObject("android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE") ?: root
            val result = Intent().apply {
                putExtra(EXTRA_ENROLLMENT_CODE, json.optString("enrollment_code"))
                putExtra(EXTRA_SERVER_URL,       json.optString("server_url"))
                putExtra(EXTRA_STORE_ID,         json.optString("store_id"))
            }
            setResult(RESULT_OK, result)
        } catch (e: Exception) {
            Toast.makeText(this, "Noto'g'ri QR kod", Toast.LENGTH_SHORT).show()
            setResult(RESULT_CANCELED)
        }
        finish()
    }
}
