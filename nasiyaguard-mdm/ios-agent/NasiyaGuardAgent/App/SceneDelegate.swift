import UIKit
import SwiftUI

/// SceneDelegate — required for UISceneManifest in Info.plist.
/// All app logic lives in NasiyaGuardAgentApp (SwiftUI @main).
/// This delegate only handles scene lifecycle hooks we need for
/// lock-screen enforcement on foreground transitions.
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func sceneWillEnterForeground(_ scene: UIScene) {
        // If the device status is LOCKED, make sure the lock view is showing.
        // SwiftUI's RootView already reacts to AgentStore.shared.deviceStatus,
        // so no imperative push is needed here — this is a safety re-check.
        let status = AgentStore.shared.deviceStatus
        if status == .locked {
            NotificationCenter.default.post(name: .deviceShouldShowLock, object: nil)
        }
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        // Trigger an immediate heartbeat so the UI always shows fresh data
        // when the user opens the app after a background period.
        guard AgentStore.shared.isEnrolled else { return }
        Task {
            await HeartbeatExecutor.shared.runOnce()
        }
    }
}

extension Notification.Name {
    static let deviceShouldShowLock = Notification.Name("uz.nasiyaguard.deviceShouldShowLock")
}
