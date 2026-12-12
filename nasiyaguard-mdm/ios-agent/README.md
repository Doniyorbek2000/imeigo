# NasiyaGuard iOS Agent

NasiyaGuard MDM iOS agenti — SwiftUI + BGProcessingTask + APNs.

## Talablar

| Talab | Versiya |
|---|---|
| Xcode | 15.0+ |
| iOS deployment target | 16.0+ |
| Swift | 5.9+ |
| Apple Developer hesob | Kerak (physical device) |

## Loyiha yaratish (Xcode)

```
1. Xcode → File → New → Project → iOS → App
   Product Name:  NasiyaGuardAgent
   Bundle ID:     uz.nasiyaguard.ios-agent
   Interface:     SwiftUI
   Language:      Swift
   Min iOS:       16.0

2. Barcha Swift fayllarni loyihaga qo'shing:
   ios-agent/NasiyaGuardAgent/ papkasidagi barcha .swift fayllar

3. Info.plist ni almashtiring yoki merge qiling

4. Capabilities qo'shing (Signing & Capabilities):
   ✅ Push Notifications
   ✅ Background Modes:
      - Background fetch
      - Remote notifications
      - Background processing
      - Location updates
```

## Arxitektura

```
NasiyaGuardAgent/
├── App/
│   ├── NasiyaGuardAgentApp.swift  # @main, AppDelegate
│   └── SceneDelegate.swift        # Foreground holatni boshqarish
├── Data/
│   ├── Models.swift               # Codable DTOlar, AgentError
│   ├── ApiClient.swift            # URLSession wrapper (no deps)
│   ├── AgentStore.swift           # @MainActor ObservableObject
│   └── AgentRepository.swift      # Barcha API chaqiruvlar
├── Services/
│   ├── LocationManager.swift      # CLLocationManager
│   ├── DeviceInfo.swift           # Battery, model, OS version
│   ├── HeartbeatScheduler.swift   # BGProcessingTask + HeartbeatExecutor
│   └── RemoteCommandHandler.swift # APNs silent push → buyruq bajarish
└── UI/
    ├── RootView.swift             # Router (enrolled/locked/dashboard)
    ├── EnrollmentView.swift       # Ro'yxatdan o'tkazish UI
    ├── DashboardView.swift        # Holat ko'rsatish
    └── LockView.swift             # To'liq ekran bloklash
```

## iOS vs Android farqlari

| Xususiyat | Android | iOS |
|---|---|---|
| OS-level lock | ✅ DevicePolicyManager.lockNow() | ⚠️ MDM profile (supervised only) |
| In-app lock | ✅ LockActivity overlay | ✅ LockView (SwiftUI fullscreen) |
| Background polling | ✅ Foreground Service (aniq 5 min) | ⚠️ BGProcessingTask (OS tartibga soladi) |
| Instant commands | ✅ FCM data push | ✅ APNs silent push |
| IMEI o'qish | ✅ TelephonyManager | ❌ Apple taqiqlagan |
| Device Admin | ✅ DeviceAdminReceiver | ✅ MDM profile (supervised) |

## APNs sozlash

```bash
# 1. Apple Developer → Certificates → APNs key (.p8) yarating
# 2. Key ID va Team ID ni MDM serveriga qo'shing
# 3. .env faylga:
APNS_KEY_PATH=/path/to/AuthKey_KEYID.p8
APNS_KEY_ID=XXXXXXXXXX
APNS_TEAM_ID=XXXXXXXXXX
APNS_BUNDLE_ID=uz.nasiyaguard.ios-agent
```

## Supervised enrollment (Apple Business Manager)

To'liq OS-level lock uchun:
```
1. Apple Business Manager → Devices → Add devices
2. MDM server URL: https://nasiyaguard.uz/mdm/api/mdm/ios/
3. .mobileconfig profil: GET /api/provisioning/ios?deviceId=...
4. Configurator 2 → Prepare → Supervised → MDM server URL
```
