import SwiftUI

/// Top-level router — decides which screen to show based on AgentStore state.
///
/// State machine:
///   isEnrolled == false  →  EnrollmentView
///   isEnrolled == true
///     status == .locked  →  LockView (full-screen)
///     otherwise          →  DashboardView
struct RootView: View {

    @EnvironmentObject private var store: AgentStore
    @State private var showLock = false

    var body: some View {
        Group {
            if !store.isEnrolled {
                EnrollmentView()
            } else if store.deviceStatus.isLocked || showLock {
                LockView()
                    .transition(.opacity)
            } else {
                DashboardView()
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.25), value: store.deviceStatus)
        .onReceive(
            NotificationCenter.default.publisher(for: .deviceShouldShowLock)
        ) { _ in
            showLock = true
        }
        .onChange(of: store.deviceStatus) { _, newStatus in
            if newStatus != .locked {
                showLock = false
            }
        }
    }
}
