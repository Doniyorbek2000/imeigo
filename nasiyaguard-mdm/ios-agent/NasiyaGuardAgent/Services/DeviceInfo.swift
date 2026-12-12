import UIKit

/// Static helpers for reading device-level information.
enum DeviceInfo {

    /// Battery level as an integer percentage (0–100).
    static var batteryPercent: Int {
        UIDevice.current.isBatteryMonitoringEnabled = true
        let level = UIDevice.current.batteryLevel   // -1.0 if unknown
        guard level >= 0 else { return 100 }
        return Int(level * 100)
    }

    /// iOS devices do not expose the IMEI to third-party apps (Apple policy).
    /// We send an empty string; the server was set up to skip IMEI validation
    /// for iOS enrollments (platform == IOS in the provisioning QR).
    /// The enrollment code is the sole auth credential for iOS.
    static var imei: String { "" }

    /// Human-readable device model string (e.g. "iPhone 15 Pro").
    static var modelName: String {
        var systemInfo = utsname()
        uname(&systemInfo)
        let machineMirror = Mirror(reflecting: systemInfo.machine)
        return machineMirror.children.reduce("") { id, element in
            guard let value = element.value as? Int8, value != 0 else { return id }
            return id + String(UnicodeScalar(UInt8(value)))
        }
    }

    /// iOS version string (e.g. "17.4.1").
    static var osVersion: String { UIDevice.current.systemVersion }
}
