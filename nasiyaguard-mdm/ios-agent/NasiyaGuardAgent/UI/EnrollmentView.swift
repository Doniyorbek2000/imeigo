import SwiftUI
import AVFoundation

struct EnrollmentView: View {

    @EnvironmentObject private var store: AgentStore

    @State private var enrollmentCode  = ""
    @State private var isLoading       = false
    @State private var errorMessage: String?
    @State private var showScanner     = false

    private let repo = AgentRepository.shared

    // ── Body ──────────────────────────────────────────────────────────────────

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {

                // ── Header ────────────────────────────────────────────────────
                headerSection

                // ── Form card ─────────────────────────────────────────────────
                formCard
                    .padding(.horizontal, 24)
                    .padding(.top, 32)

                // ── Footer note ───────────────────────────────────────────────
                Text("Do'kon xodimi tomonidan taqdim etilgan QR kodni\nskanerlang yoki kodni qo'lda kiriting.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .padding(.top, 24)
                    .padding(.horizontal, 32)
                    .padding(.bottom, 40)
            }
        }
        .background(Color(.systemGroupedBackground))
        .sheet(isPresented: $showScanner) {
            QRScannerView { scanned in
                showScanner    = false
                handleQRResult(scanned)
            }
        }
    }

    // ── Header ────────────────────────────────────────────────────────────────

    private var headerSection: some View {
        VStack(spacing: 16) {
            Spacer().frame(height: 60)

            // Shield logo
            ZStack {
                Circle()
                    .fill(Color.accentColor.opacity(0.15))
                    .frame(width: 100, height: 100)
                Image(systemName: "lock.shield.fill")
                    .font(.system(size: 48))
                    .foregroundColor(.accentColor)
            }

            Text("NasiyaGuard")
                .font(.system(size: 28, weight: .bold))
                .foregroundColor(.accentColor)

            Text("Qurilmani Ro'yxatdan O'tkazish")
                .font(.headline)

            Text("Nasiya to'lovini ta'minlash uchun bu telefon\nxavfsizligi ta'minlanmoqda")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 32)

            Spacer().frame(height: 8)
        }
    }

    // ── Form card ─────────────────────────────────────────────────────────────

    private var formCard: some View {
        VStack(spacing: 20) {

            // Error banner
            if let error = errorMessage {
                HStack(spacing: 12) {
                    Image(systemName: "exclamationmark.triangle.fill")
                        .foregroundColor(.red)
                    Text(error)
                        .font(.subheadline)
                        .foregroundColor(.red)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.red.opacity(0.1))
                .cornerRadius(12)
            }

            // Code text field
            VStack(alignment: .leading, spacing: 8) {
                Label("Ro'yxatdan o'tkazish kodi", systemImage: "key.fill")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)

                TextField("ENC-XXXXXXXXXXXX", text: $enrollmentCode)
                    .textFieldStyle(.plain)
                    .font(.system(.body, design: .monospaced))
                    .autocapitalization(.allCharacters)
                    .disableAutocorrection(true)
                    .padding(14)
                    .background(Color(.secondarySystemGroupedBackground))
                    .cornerRadius(12)
                    .overlay(
                        RoundedRectangle(cornerRadius: 12)
                            .stroke(Color(.separator), lineWidth: 0.5)
                    )
                    .submitLabel(.done)
                    .onSubmit { Task { await enroll() } }
            }

            // Activate button
            Button {
                Task { await enroll() }
            } label: {
                HStack {
                    if isLoading {
                        ProgressView()
                            .tint(.white)
                            .padding(.trailing, 8)
                    }
                    Text(isLoading ? "Tekshirilmoqda…" : "Faollashtirish")
                        .fontWeight(.semibold)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 52)
                .background(
                    isLoading || enrollmentCode.trimmingCharacters(in: .whitespaces).isEmpty
                        ? Color.accentColor.opacity(0.5)
                        : Color.accentColor
                )
                .foregroundColor(.white)
                .cornerRadius(14)
            }
            .disabled(
                isLoading || enrollmentCode.trimmingCharacters(in: .whitespaces).isEmpty
            )

            // QR scan button
            Button {
                showScanner = true
            } label: {
                HStack {
                    Image(systemName: "qrcode.viewfinder")
                    Text("QR Kod Skanerlash")
                        .fontWeight(.medium)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 52)
                .background(Color(.secondarySystemGroupedBackground))
                .foregroundColor(.accentColor)
                .cornerRadius(14)
                .overlay(
                    RoundedRectangle(cornerRadius: 14)
                        .stroke(Color.accentColor, lineWidth: 1.5)
                )
            }
        }
        .padding(20)
        .background(Color(.systemBackground))
        .cornerRadius(20)
        .shadow(color: .black.opacity(0.06), radius: 12, x: 0, y: 4)
    }

    // ── Actions ───────────────────────────────────────────────────────────────

    private func enroll() async {
        let code = enrollmentCode.trimmingCharacters(in: .whitespaces)
        guard !code.isEmpty else { return }

        isLoading    = true
        errorMessage = nil

        do {
            await store.saveProvisioningData(
                enrollmentCode: code,
                serverUrl: store.serverUrl ?? "https://nasiyaguard.uz/mdm",
                storeId:   store.storeId   ?? ""
            )
            try await repo.enroll(
                enrollmentCode: code,
                fcmToken:       store.fcmToken
            )
            HeartbeatScheduler.shared.scheduleNext()
            LocationManager.shared.requestAuthorization()
        } catch let error as AgentError {
            errorMessage = error.errorDescription
        } catch {
            errorMessage = "Noma'lum xato: \(error.localizedDescription)"
        }

        isLoading = false
    }

    private func handleQRResult(_ raw: String) {
        // Try JSON bundle first: {"enrollment_code":"...","server_url":"...","store_id":"..."}
        if let data = raw.data(using: .utf8),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: String] {
            Task { @MainActor in
                await store.saveProvisioningData(
                    enrollmentCode: json["enrollment_code"] ?? "",
                    serverUrl:      json["server_url"]      ?? store.serverUrl ?? "https://nasiyaguard.uz/mdm",
                    storeId:        json["store_id"]        ?? ""
                )
                enrollmentCode = json["enrollment_code"] ?? ""
            }
        } else if raw.hasPrefix("ENC-") {
            enrollmentCode = raw.trimmingCharacters(in: .whitespaces)
        } else {
            errorMessage = "Noto'g'ri QR kod"
        }
    }
}

// ─── QR Scanner ───────────────────────────────────────────────────────────────

struct QRScannerView: UIViewControllerRepresentable {

    var onScan: (String) -> Void

    func makeUIViewController(context: Context) -> QRScannerViewController {
        QRScannerViewController(onScan: onScan)
    }

    func updateUIViewController(_ uiViewController: QRScannerViewController, context: Context) {}
}

final class QRScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {

    private var captureSession: AVCaptureSession?
    var onScan: (String) -> Void

    init(onScan: @escaping (String) -> Void) {
        self.onScan = onScan
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        setupCamera()
    }

    private func setupCamera() {
        guard let device = AVCaptureDevice.default(for: .video),
              let input  = try? AVCaptureDeviceInput(device: device) else { return }

        let session = AVCaptureSession()
        session.addInput(input)

        let output = AVCaptureMetadataOutput()
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: .main)
        output.metadataObjectTypes = [.qr]

        let preview = AVCaptureVideoPreviewLayer(session: session)
        preview.frame = view.bounds
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)

        captureSession = session
        DispatchQueue.global(qos: .userInitiated).async { session.startRunning() }
    }

    func metadataOutput(
        _ output: AVCaptureMetadataOutput,
        didOutput metadataObjects: [AVMetadataObject],
        from connection: AVCaptureConnection
    ) {
        guard let obj = metadataObjects.first as? AVMetadataMachineReadableCodeObject,
              let value = obj.stringValue else { return }
        captureSession?.stopRunning()
        onScan(value)
    }
}

#Preview {
    EnrollmentView()
        .environmentObject(AgentStore.shared)
}
