import SwiftUI

/// Full-screen lock overlay shown when server pushes status = LOCKED.
///
/// iOS limitations vs Android:
///  - iOS does NOT allow third-party apps to lock the entire screen OS-level.
///  - What we CAN do:
///    1. Show this full-screen SwiftUI view that covers all app content.
///    2. Prevent dismissal (no swipe-down, no home button handling in-app).
///    3. Send a critical push notification that shows on the lock screen.
///    4. For supervised devices enrolled via Apple Business Manager, the
///       MDM server can send a true "Device Lock" command via APNs MDM protocol.
///  - This view is the in-app enforcement layer (supplement to MDM profile).
struct LockView: View {

    @EnvironmentObject private var store: AgentStore

    var body: some View {
        ZStack {
            // ── Background gradient ───────────────────────────────────────────
            LinearGradient(
                colors: [Color(red: 0.80, green: 0.10, blue: 0.10),
                         Color(red: 0.55, green: 0.07, blue: 0.07)],
                startPoint: .topLeading,
                endPoint:   .bottomTrailing
            )
            .ignoresSafeArea()

            ScrollView {
                VStack(spacing: 0) {

                    Spacer().frame(height: 80)

                    // Lock icon
                    Image(systemName: "lock.fill")
                        .font(.system(size: 72))
                        .foregroundColor(.white)
                        .padding(.bottom, 24)

                    // Title
                    Text("To'lov Eslatmasi")
                        .font(.system(size: 26, weight: .bold))
                        .foregroundColor(.white)
                        .padding(.bottom, 8)

                    // Divider
                    Rectangle()
                        .fill(Color.white.opacity(0.3))
                        .frame(width: 60, height: 2)
                        .padding(.bottom, 24)

                    // Message card
                    messageCard

                    // Store phone
                    if let phone = store.storePhone {
                        storePhoneSection(phone: phone)
                    }

                    // Action buttons
                    actionButtons

                    // Footer
                    Text("Xavfsizlik: Bu ekrandan chiqib bo'lmaydi")
                        .font(.caption2)
                        .foregroundColor(.white.opacity(0.5))
                        .padding(.top, 24)
                        .padding(.bottom, 40)
                }
                .padding(.horizontal, 24)
            }
        }
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .interactiveDismissDisabled(true)
    }

    // ── Message card ──────────────────────────────────────────────────────────

    private var messageCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(displayMessage)
                .font(.body)
                .foregroundColor(.white)
                .lineSpacing(6)
                .multilineTextAlignment(.leading)
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.15))
        .cornerRadius(16)
        .padding(.bottom, 24)
    }

    private var displayMessage: String {
        store.lockMessage ??
        "Hurmatli mijoz!\n\nTelefoningiz to'lov muddati o'tganligi sababli vaqtincha bloklangan.\n\nTo'lovni amalga oshirish uchun do'kon bilan bog'laning.\n\nTo'lov qilganingizdan keyin telefon avtomatik ochilib qoladi."
    }

    // ── Store phone ───────────────────────────────────────────────────────────

    private func storePhoneSection(phone: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: "phone.fill")
                .foregroundColor(.white)
            Text(phone)
                .font(.title3.weight(.bold))
                .foregroundColor(.white)
        }
        .padding(.bottom, 24)
    }

    // ── Buttons ───────────────────────────────────────────────────────────────

    @ViewBuilder
    private var actionButtons: some View {
        if let phone = store.storePhone {
            Button {
                callPhone(phone)
            } label: {
                Label("Do'kon Bilan Bog'lanish", systemImage: "phone.fill")
                    .fontWeight(.semibold)
                    .frame(maxWidth: .infinity)
                    .frame(height: 54)
                    .background(Color.white)
                    .foregroundColor(Color(red: 0.80, green: 0.10, blue: 0.10))
                    .cornerRadius(14)
            }
            .padding(.bottom, 12)
        }

        Button {
            if let phone = store.storePhone { callPhone(phone) }
        } label: {
            Label("To'lov Qilish", systemImage: "creditcard.fill")
                .fontWeight(.semibold)
                .frame(maxWidth: .infinity)
                .frame(height: 54)
                .background(Color.white.opacity(0.2))
                .foregroundColor(.white)
                .cornerRadius(14)
                .overlay(
                    RoundedRectangle(cornerRadius: 14)
                        .stroke(Color.white.opacity(0.5), lineWidth: 1)
                )
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private func callPhone(_ phone: String) {
        let cleaned = phone.replacingOccurrences(of: " ", with: "")
        guard let url = URL(string: "tel://\(cleaned)"),
              UIApplication.shared.canOpenURL(url) else { return }
        UIApplication.shared.open(url)
    }
}

#Preview {
    LockView()
        .environmentObject({
            let s = AgentStore.shared
            return s
        }())
}
