import Foundation
import CoreLocation

/// Lightweight wrapper around CLLocationManager.
/// Requests "always" authorization for background location tracking.
/// HeartbeatExecutor reads lastCoordinate on every poll.
final class LocationManager: NSObject, CLLocationManagerDelegate {

    static let shared = LocationManager()

    private let manager = CLLocationManager()
    private(set) var lastCoordinate: (Double?, Double?) = (nil, nil)

    private override init() {
        super.init()
        manager.delegate           = self
        manager.desiredAccuracy    = kCLLocationAccuracyHundredMeters
        manager.distanceFilter     = 100   // only update after 100m change
        manager.pausesLocationUpdatesAutomatically = true
        manager.allowsBackgroundLocationUpdates    = true
    }

    // ── Authorization ─────────────────────────────────────────────────────────

    func requestAuthorization() {
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestAlwaysAuthorization()
        case .authorizedWhenInUse:
            manager.requestAlwaysAuthorization()
        case .authorizedAlways:
            startMonitoring()
        default:
            break
        }
    }

    private func startMonitoring() {
        manager.startUpdatingLocation()
    }

    // ── CLLocationManagerDelegate ─────────────────────────────────────────────

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            startMonitoring()
        default:
            break
        }
    }

    func locationManager(
        _ manager: CLLocationManager,
        didUpdateLocations locations: [CLLocation]
    ) {
        guard let loc = locations.last else { return }
        lastCoordinate = (loc.coordinate.latitude, loc.coordinate.longitude)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        print("[LocationManager] Failed: \(error.localizedDescription)")
    }
}
