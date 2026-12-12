import Foundation
import BackgroundTasks

/// Schedules and executes the 5-minute BGProcessingTask heartbeat.
///
/// iOS Background Task constraints:
///   - BGAppRefreshTask has a minimum interval of ~15 minutes (system enforced).
///   - BGProcessingTask can run more frequently but requires power / network.
///   - For guaranteed 5-minute delivery we rely on BOTH:
///       (a) BGProcessingTask for background wakeups
///       (b) APNs silent push (RemoteCommandHandler) for instant commands
///       (c) SceneDelegate.sceneDidBecomeActive for foreground refresh
///
/// Note: iOS will not wake the app every exactly 5 minutes — the OS batches
/// background tasks for battery efficiency. The server accepts any interval.
final class HeartbeatScheduler {

    static let shared = HeartbeatScheduler()
    private init() {}

    private let taskIdentifier = "uz.nasiyaguard.ios-agent.heartbeat"

    // ── Registration (call once at app launch) ────────────────────────────────

    func register() {
        BGTaskScheduler.shared.register(
            forTaskWithIdentifier: taskIdentifier,
            using: nil
        ) { task in
            self.handleTask(task as! BGProcessingTask)
        }
    }

    // ── Schedule the next run ─────────────────────────────────────────────────

    func scheduleNext() {
        let request = BGProcessingTaskRequest(identifier: taskIdentifier)
        request.requiresNetworkConnectivity = true
        request.requiresExternalPower       = false
        request.earliestBeginDate           = Date(timeIntervalSinceNow: 5 * 60)  // 5 min

        do {
            try BGTaskScheduler.shared.submit(request)
        } catch {
            print("[HeartbeatScheduler] Submit failed: \(error.localizedDescription)")
        }
    }

    // ── Task handler ──────────────────────────────────────────────────────────

    private func handleTask(_ task: BGProcessingTask) {
        // Reschedule immediately so the chain continues
        scheduleNext()

        let heartbeatTask = Task {
            await HeartbeatExecutor.shared.runOnce()
            task.setTaskCompleted(success: true)
        }

        task.expirationHandler = {
            heartbeatTask.cancel()
            task.setTaskCompleted(success: false)
        }
    }
}

// ─── HeartbeatExecutor ────────────────────────────────────────────────────────

/// Performs one complete heartbeat cycle:
///   1. Send status poll
///   2. Process pending commands
///   3. Acknowledge each command
actor HeartbeatExecutor {

    static let shared = HeartbeatExecutor()
    private init() {}

    private let repo = AgentRepository.shared

    func runOnce() async {
        guard await AgentStore.shared.isEnrolled else { return }

        do {
            let commands = try await repo.sendHeartbeat()
            for cmd in commands {
                await processCommand(cmd)
            }
        } catch {
            print("[HeartbeatExecutor] Heartbeat failed: \(error.localizedDescription)")
        }
    }

    private func processCommand(_ cmd: PendingCommand) async {
        guard let type = MdmCommandType(rawValue: cmd.command) else {
            print("[HeartbeatExecutor] Unknown command: \(cmd.command)")
            return
        }

        switch type {
        case .lock:
            // Status updated by sendHeartbeat → AgentStore → RootView shows LockView
            NotificationCenter.default.post(name: .deviceShouldShowLock, object: nil)
            LockNotification.show()

        case .unlock:
            // Status already set to ACTIVE/PAID_OFF in sendHeartbeat
            LockNotification.cancel()

        case .sendReminder:
            ReminderNotification.show(
                message: await AgentStore.shared.lockMessage
            )

        case .getLocation:
            try? await repo.pushLocation()
            // GET_LOCATION is acknowledged by the location push
            return
        }

        // Acknowledge all commands except GET_LOCATION
        try? await repo.acknowledgeCommand(commandId: cmd.id)
    }
}
