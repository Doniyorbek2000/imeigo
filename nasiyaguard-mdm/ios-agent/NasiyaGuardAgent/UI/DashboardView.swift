import SwiftUI

/// Shows device status after successful enrollment.
/// No management controls — this is the customer-facing agent.
struct DashboardView: View {

    @EnvironmentObject private var store: AgentStore
    @State private var isRefreshing = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    statusCard
                    detailsCard
                    infoCard
                }
                .padding()
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("NasiyaGuard")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Task { await refresh() }
                    } label: {
                        if isRefreshing {
                            ProgressView().tint(.accentColor)
                        } else {
                            Image(systemName: "arrow.clockwise")
                        }
                    }
                    .disabled(isRefreshing)
                }
            }
            .refreshable { await refresh() }
        }
    }

    // ── Status card ───────────────────────────────────────────────────────────

    private var statusCard: some View {
        VStack(spacing: 16) {

            ZStack {
                Circle()
                    .fill(statusColor.opacity(0.15))
                    .frame(width: 80, height: 80)
                Image(systemName: statusIcon)
                    .font(.system(size: 36))
                    .foregroundColor(statusColor)
            }

            Text(store.deviceStatus.displayLabel)
                .font(.title2.weight(.bold))
                .foregroundColor(statusColor)

            if let heartbeat = store.lastHeartbeat {
                Text("Oxirgi yangilanish: \(heartbeat.formatted(.relative(presentation: .named)))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 28)
        .background(Color(.systemBackground))
        .cornerRadius(20)
        .shadow(color: .black.opacity(0.05), radius: 10)
    }

    // ── Details card ──────────────────────────────────────────────────────────

    private var detailsCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Qurilma ma'lumotlari")
                .font(.headline)
                .padding(.horizontal, 20)
                .padding(.top, 16)
                .padding(.bottom, 12)

            Divider()

            if let deviceId = store.deviceId {
                detailRow(icon: "cpu", label: "Qurilma ID", value: String(deviceId.prefix(16)) + "…")
            }

            detailRow(icon: "battery.100", label: "Batareya", value: "\(DeviceInfo.batteryPercent)%")

            detailRow(icon: "iphone", label: "Model", value: DeviceInfo.modelName)

            detailRow(icon: "gear", label: "iOS", value: DeviceInfo.osVersion)
        }
        .background(Color(.systemBackground))
        .cornerRadius(20)
        .shadow(color: .black.opacity(0.05), radius: 10)
    }

    private func detailRow(icon: String, label: String, value: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: icon)
                .frame(width: 22)
                .foregroundColor(.accentColor)
            Text(label)
                .foregroundStyle(.secondary)
            Spacer()
            Text(value)
                .fontWeight(.medium)
                .foregroundStyle(.primary)
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 14)
        .overlay(alignment: .bottom) {
            Divider().padding(.leading, 56)
        }
    }

    // ── Info card ─────────────────────────────────────────────────────────────

    private var infoCard: some View {
        HStack(spacing: 14) {
            Image(systemName: "info.circle.fill")
                .foregroundColor(.accentColor)
                .font(.title3)
            Text("Bu ilova orqa fonda ishlaydi va to'lov monitoring qiladi. Nasiya to'liq to'langandan keyin avtomatik o'chiriladi.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .padding(16)
        .background(Color.accentColor.opacity(0.07))
        .cornerRadius(14)
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private var statusColor: Color {
        switch store.deviceStatus {
        case .active:  return .green
        case .warning: return .orange
        case .locked:  return .red
        case .paidOff: return .blue
        }
    }

    private var statusIcon: String {
        switch store.deviceStatus {
        case .active:  return "checkmark.shield.fill"
        case .warning: return "exclamationmark.shield.fill"
        case .locked:  return "lock.shield.fill"
        case .paidOff: return "checkmark.seal.fill"
        }
    }

    private func refresh() async {
        isRefreshing = true
        await HeartbeatExecutor.shared.runOnce()
        isRefreshing = false
    }
}

#Preview {
    DashboardView()
        .environmentObject(AgentStore.shared)
}
