import SwiftUI
import BackgroundTasks
import UserNotifications

@main
struct NasiyaGuardAgentApp: App {

    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(AgentStore.shared)
        }
    }
}

// ─── App Delegate ─────────────────────────────────────────────────────────────

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        // 1. Notification permission + delegate
        UNUserNotificationCenter.current().delegate = self
        requestNotificationPermission()

        // 2. Register for APNs (required even when not locked — for SEND_REMINDER)
        application.registerForRemoteNotifications()

        // 3. Register BGTask identifier declared in Info.plist
        HeartbeatScheduler.shared.register()

        // 4. If already enrolled, kick off the first heartbeat schedule
        if AgentStore.shared.isEnrolled {
            HeartbeatScheduler.shared.scheduleNext()
        }

        return true
    }

    // ── APNs token ────────────────────────────────────────────────────────────

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        AgentStore.shared.saveFcmToken(token)
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: Error
    ) {
        print("[AppDelegate] APNs registration failed: \(error.localizedDescription)")
    }

    // ── Remote notification (data-only push → silent FCM-style command) ───────

    func application(
        _ application: UIApplication,
        didReceiveRemoteNotification userInfo: [AnyHashable: Any],
        fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
    ) {
        Task {
            await RemoteCommandHandler.shared.handle(userInfo: userInfo)
            completionHandler(.newData)
        }
    }

    // ── Foreground notification display ───────────────────────────────────────

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .badge])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        completionHandler()
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private func requestNotificationPermission() {
        UNUserNotificationCenter.current().requestAuthorization(
            options: [.alert, .sound, .badge]
        ) { granted, error in
            if let error { print("[AppDelegate] Notification permission error: \(error)") }
            print("[AppDelegate] Notification permission granted: \(granted)")
        }
    }
}
