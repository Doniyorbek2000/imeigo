# NasiyaGuard MDM — Mobil Agentlar

NasiyaGuard MDM platformasining Android va iOS agentlari uchun to'liq texnik qo'llanma.

---

## Umumiy ko'rinish

```
                    ┌─────────────────────────────────────┐
                    │         NasiyaGuard MDM Server       │
                    │   (nasiyaguard-mdm/  port 3001)      │
                    │                                      │
                    │  POST /api/device/enroll             │
                    │  GET  /api/device/status             │
                    │  POST /api/device/status  (ack)      │
                    │  POST /api/device/location           │
                    │  GET  /api/provisioning/qr           │
                    │  GET  /api/provisioning/ios          │
                    └────────────┬────────────────────────-┘
                                 │ HTTPS + JSON
               ┌─────────────────┴─────────────────┐
               │                                   │
   ┌───────────▼──────────┐           ┌────────────▼─────────┐
   │   Android Agent       │           │     iOS Agent         │
   │  uz.nasiyaguard.agent │           │  uz.nasiyaguard.      │
   │                       │           │  ios-agent            │
   │  • Device Admin       │           │  • APNs push          │
   │  • FCM push           │           │  • BGProcessingTask   │
   │  • Foreground Service │           │  • SwiftUI LockView   │
   │  • LockActivity       │           │  • MDM profile (opt.) │
   └───────────────────────┘           └──────────────────────┘
```

---

## 1. Android Agent

### Papka strukturasi

```
nasiyaguard-mdm/android-agent/
├── build.gradle.kts                    # Root build file
├── settings.gradle.kts                 # Modul registratsiyasi
├── gradle.properties                   # JVM va AndroidX sozlamalari
├── app/
│   ├── build.gradle.kts               # App dependencies (Retrofit, Firebase, Coroutines…)
│   ├── google-services.json           # ⚠️ ALMASHTIRING — real Firebase proyekt fayli
│   ├── proguard-rules.pro             # Release minifikatsiya qoidalari
│   └── src/main/
│       ├── AndroidManifest.xml        # Ruxsatlar, activity, service, receiver
│       ├── java/uz/nasiyaguard/agent/
│       │   ├── NasiyaGuardApp.kt      # Application class
│       │   ├── data/
│       │   │   ├── model/Models.kt    # EnrollRequest/Response, PendingCommand…
│       │   │   ├── network/
│       │   │   │   ├── ApiService.kt  # Retrofit interface
│       │   │   │   └── ApiClient.kt   # OkHttp + Retrofit singleton
│       │   │   ├── local/
│       │   │   │   ├── PrefsKeys.kt   # DataStore preference keys
│       │   │   │   └── AgentDataStore.kt
│       │   │   └── repository/
│       │   │       └── AgentRepository.kt
│       │   ├── ui/
│       │   │   ├── MainActivity.kt    # Ro'yxatdan o'tkazish ekrani
│       │   │   ├── LockActivity.kt    # To'liq ekran blok
│       │   │   ├── QrScanActivity.kt  # QR kamera skaneri
│       │   │   └── viewmodel/
│       │   │       ├── EnrollViewModel.kt
│       │   │       └── DashboardViewModel.kt
│       │   ├── service/
│       │   │   └── HeartbeatService.kt  # START_STICKY, 5-daqiqa loop
│       │   ├── receiver/
│       │   │   ├── MyDeviceAdminReceiver.kt
│       │   │   └── BootReceiver.kt
│       │   ├── fcm/
│       │   │   └── NasiyaFcmService.kt
│       │   └── util/
│       │       └── ImeiUtil.kt
│       └── res/
│           ├── layout/               # activity_main, activity_lock, activity_qr_scan
│           ├── values/               # strings, colors, themes
│           ├── xml/                  # device_admin, network_security_config
│           └── drawable/             # ic_launcher_foreground, bg_circle
```

### O'rnatish va ishga tushirish

```bash
# 1. Android Studio-da oching
File → Open → nasiyaguard-mdm/android-agent/

# 2. Firebase loyiha yarating (bir marta)
# console.firebase.google.com → Yangi loyiha → Android ilovasi qo'shing
# Package name: uz.nasiyaguard.agent
# google-services.json → app/ papkasiga nusxa oling

# 3. Debug build
./gradlew assembleDebug

# 4. Release build (imzolangan)
./gradlew assembleRelease
# APK: app/build/outputs/apk/release/app-release.apk
```

### Muhim sozlamalar

```kotlin
// app/build.gradle.kts
buildConfigField("String", "DEFAULT_SERVER_URL", "\"https://nasiyaguard.uz/mdm\"")
// Bu URL provisioning QR orqali overridega uchraydi
```

### Qurilmani ro'yxatdan o'tkazish (3 usul)

**1-usul: QR kod (tavsiya etiladi)**
```
Do'kon dashboard → Qurilma tanlang → "QR" tugmasi
→ Android qurilmada: Zavod reset → WiFi sozlash ekrani → QR skanerlang
→ Agent avtomatik o'rnatiladi va enrollmentCode bilan bog'lanadi
```

**2-usul: Qo'lda kod kiritish**
```
Agent APK o'rnatiladi → MainActivity ochiladi → ENC-... kodi kiritiladi
→ Device Admin ruxsati beriladi → Ro'yxatdan o'tkazish tugaydi
```

**3-usul: Enterprise provisioning (Device Owner)**
```json
// /api/provisioning/qr response ichidagi JSON:
{
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME":
    "uz.nasiyaguard.agent/.receiver.MyDeviceAdminReceiver",
  "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION":
    "https://releases.nasiyaguard.uz/agent/nasiyaguard-agent-latest.apk",
  "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
    "server_url":      "https://nasiyaguard.uz/mdm",
    "store_id":        "STORE_ID",
    "enrollment_code": "ENC-XXXXXXXXXXXX"
  }
}
```

### API protokoli (Android → Server)

| Vaqt | Chaqiruv | Maqsad |
|------|---------|--------|
| Bir marta | `POST /api/device/enroll` | FCM token va IMEI bog'lash |
| Har 5 daqiqada | `GET /api/device/status?code=...&battery=...&lat=...&lon=...` | Heartbeat + buyruqlar |
| Buyruq bajarilgach | `POST /api/device/status` `{code, commandId}` | ACK |
| GET_LOCATION buyrug'idan keyin | `POST /api/device/location` | Joylashuv push |

### Buyruqlar bajarish

```
Server → HeartbeatService.pendingCommands[] yoki FCM push
         ↓
LOCK        → DevicePolicyManager.lockNow() + LockActivity
UNLOCK      → LockActivity.finish() + status = ACTIVE
SEND_REMINDER → Notification
GET_LOCATION → Darhol location push + ACK
```

---

## 2. iOS Agent

### Papka strukturasi

```
nasiyaguard-mdm/ios-agent/
├── NasiyaGuardAgent.xcodeproj/     # Xcode proyekt (Xcode'da yarating)
└── NasiyaGuardAgent/
    ├── Info.plist                  # BGTask IDs, UIBackgroundModes, NSLocation*
    ├── App/
    │   ├── NasiyaGuardAgentApp.swift  # @main SwiftUI entry
    │   └── SceneDelegate.swift        # Foreground hook
    ├── Data/
    │   ├── Models.swift               # Codable DTOlar, AgentError
    │   ├── ApiClient.swift            # URLSession, no third-party deps
    │   ├── AgentStore.swift           # @MainActor ObservableObject
    │   └── AgentRepository.swift      # API → Store yangilash
    ├── Services/
    │   ├── LocationManager.swift      # CLLocationManager always auth
    │   ├── DeviceInfo.swift           # Battery, model, iOS version
    │   ├── HeartbeatScheduler.swift   # BGProcessingTask + HeartbeatExecutor actor
    │   └── RemoteCommandHandler.swift # APNs silent push handler
    └── UI/
        ├── RootView.swift             # !enrolled / locked / dashboard router
        ├── EnrollmentView.swift       # Kod kiritish + QR skaner
        ├── DashboardView.swift        # Holat dashboard
        └── LockView.swift             # To'liq ekran bloklash
```

### Xcode-da yaratish

```
1. Xcode 15 → File → New → Project → iOS → App
   Product Name:    NasiyaGuardAgent
   Team:            [Apple Developer Account]
   Organization ID: uz.nasiyaguard
   Bundle ID:       uz.nasiyaguard.ios-agent
   Interface:       SwiftUI
   Language:        Swift

2. Barcha .swift fayllarni qo'shing:
   File → Add Files to "NasiyaGuardAgent"
   → ios-agent/NasiyaGuardAgent/ papkasidagi barcha fayllar

3. Info.plist ni almashtiring:
   ios-agent/NasiyaGuardAgent/Info.plist mazmunini ko'chiring

4. Signing & Capabilities:
   + Push Notifications
   + Background Modes: [fetch] [remote-notification] [background-processing] [location]
```

### APNs sozlash (server tomonida)

```bash
# Apple Developer → Certificates → Keys → "+" → Apple Push Notifications service
# Key ID va .p8 faylini saqlang

# MDM server .env:
APNS_KEY_PATH=/secrets/AuthKey_KEYID.p8
APNS_KEY_ID=XXXXXXXXXX
APNS_TEAM_ID=XXXXXXXXXX
APNS_BUNDLE_ID=uz.nasiyaguard.ios-agent
APNS_PRODUCTION=true   # production uchun; false = sandbox
```

### Silent push format (server → iOS)

```json
{
  "aps": {
    "content-available": 1,
    "sound": "",
    "alert": ""
  },
  "command":      "LOCK",
  "command_id":   "clog_abc123",
  "lock_message": "To'lov muddati o'tdi. Do'kon: +998901234567"
}
```

### iOS cheklovlari va yechimlar

| Muammo | Yechim |
|--------|--------|
| OS-level lock yo'q | APNs silent push → LockView fullscreen + kritik notification |
| IMEI o'qib bo'lmaydi | Faqat enrollmentCode bilan autentifikatsiya |
| BGTask ~15 min limitli | APNs silent push orqali zudlik bilan buyruq + BGTask backup |
| Orqa fon cheklovi | `UIBackgroundModes: location` bilan GPS uzluksiz ishlaydi |

### Supervised enrollment (to'liq MDM uchun)

```
Talablar: Apple Business Manager + Apple Configurator 2

1. Apple Business Manager → Devices → MDM Server qo'shing
   MDM Server URL: https://nasiyaguard.uz/mdm/api/mdm/ios/

2. .mobileconfig profil olish:
   GET https://nasiyaguard.uz/mdm/api/provisioning/ios?deviceId=DEVICE_ID
   
3. Qurilmaga yuklash:
   Configurator 2 → Actions → Apply → Profile → .mobileconfig
   YOKI Email/Safari orqali

4. Supervised qurilmada to'liq lockdown:
   Server → DeviceLock MDM command → qurilma PIN screen ko'rsatadi
```

---

## 3. Server sozlamalari (ikkala platforma uchun)

### .env (nasiyaguard-mdm/)

```env
# Database
DATABASE_URL="postgresql://postgres:pass@localhost:5433/nasiyaguard"

# Auth
AUTH_SECRET="openssl rand -hex 32 natijasi"

# Payment gateways
CLICK_SECRET_KEY="click-secret-kalitingiz"
PAYME_SECRET_KEY="payme-merchant-kalitingiz"

# IMEI registry sync
IMEI_REGISTRY_URL="https://nasiyaguard.uz"
IMEI_REGISTRY_API_KEY="registry-sync-api-key"

# Mobile
NEXT_PUBLIC_SERVER_URL="https://nasiyaguard.uz/mdm"
NEXT_PUBLIC_BASE_PATH="/mdm"

# Firebase (Android FCM)
FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'

# APNs (iOS)
APNS_KEY_PATH="/secrets/AuthKey_KEYID.p8"
APNS_KEY_ID="XXXXXXXXXX"
APNS_TEAM_ID="XXXXXXXXXX"
APNS_BUNDLE_ID="uz.nasiyaguard.ios-agent"
```

### FCM server push (Android, Node.js)

```javascript
// server tomonidan FCM yuborish (firebase-admin SDK)
const admin = require('firebase-admin');

await admin.messaging().send({
  token: device.fcmToken,
  data: {
    command:      'LOCK',
    command_id:   commandLog.id,
    lock_message: 'To\'lov muddati o\'tdi. +998901234567'
  },
  android: {
    priority: 'high',
  }
});
```

### APNs server push (iOS)

```typescript
// nasiyaguard-mdm/src/lib/apns.ts (misol)
import { Notification, Provider } from 'node-apn';

const provider = new Provider({
  token: {
    key:    process.env.APNS_KEY_PATH!,
    keyId:  process.env.APNS_KEY_ID!,
    teamId: process.env.APNS_TEAM_ID!,
  },
  production: process.env.APNS_PRODUCTION === 'true',
});

const note = new Notification();
note.payload = {
  command:      'LOCK',
  command_id:   commandLog.id,
  lock_message: lockMessage,
};
note.contentAvailable = true;    // silent push
note.topic = process.env.APNS_BUNDLE_ID!;

await provider.send(note, device.fcmToken); // iOS uchun fcmToken = APNs device token
```

---

## 4. Test va debugging

### Android

```bash
# Debug logs (ADB)
adb logcat -s HeartbeatService NasiyaFcmService MainActivity LockActivity

# HeartbeatService holati
adb shell dumpsys activity services uz.nasiyaguard.agent/.service.HeartbeatService

# DataStore ma'lumotlarini ko'rish
adb shell run-as uz.nasiyaguard.agent cat files/datastore/agent_prefs.preferences_pb | xxd

# Lock komandasini sinash (server orqali)
curl -X POST https://nasiyaguard.uz/mdm/api/device/command \
  -H "Cookie: nasiyaguard_session=TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"DEVICE_ID","command":"LOCK","lockMessage":"Test blok"}'

# Unlock
curl -X POST https://nasiyaguard.uz/mdm/api/device/command \
  -H "Cookie: nasiyaguard_session=TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"DEVICE_ID","command":"UNLOCK"}'
```

### iOS

```bash
# Xcode Console filtri
os_log subsystem:uz.nasiyaguard.ios-agent

# BGTask sinash (Xcode debug)
# Debug → Simulate Background Fetch
# YOKI lldb:
e -l objc -- (void)[[BGTaskScheduler sharedScheduler]
  _simulateLaunchForTaskWithIdentifier:@"uz.nasiyaguard.ios-agent.heartbeat"]

# APNs test push (curl)
curl -v \
  --http2 \
  --cert apns.pem \
  -H "apns-topic: uz.nasiyaguard.ios-agent" \
  -H "apns-push-type: background" \
  -H "apns-priority: 5" \
  -d '{"aps":{"content-available":1},"command":"LOCK","command_id":"test"}' \
  https://api.push.apple.com/3/device/DEVICE_TOKEN
```

---

## 5. Xavfsizlik ko'rsatmalari

### Nima saqlanadi

| Ma'lumot | Android | iOS | Qanday |
|----------|---------|-----|--------|
| enrollmentCode | ✅ | ✅ | DataStore / UserDefaults |
| deviceId | ✅ | ✅ | DataStore / UserDefaults |
| serverUrl | ✅ | ✅ | DataStore / UserDefaults |
| fcmToken | ✅ | ✅ | DataStore / UserDefaults |
| Mijoz ismi | ❌ | ❌ | Serverda |
| Mijoz telefoni | ❌ | ❌ | Serverda |

### Production tavsiyalari

1. **HTTPS majburiy** — `network_security_config.xml` va `NSAppTransportSecurity` da localhost-dan boshqa hamma yerda HTTP taqiqlangan
2. **enrollmentCode** — bir martalik, faqat bir qurilmaga bog'lanadi (server tomonida tekshiriladi)
3. **FCM/APNs tokenlar** — har safar yangilanishi mumkin, `onNewToken()` / `didRegisterForRemoteNotifications` orqali saqlang
4. **ProGuard** — release build da yoqilgan, model sinflari saqlanadi

---

## 6. Fayl strukturasi (umumiy ko'rinish)

```
nasiyaguard-mdm/
├── android-agent/              ← Android (Kotlin)
│   ├── README.md
│   ├── build.gradle.kts
│   ├── settings.gradle.kts
│   └── app/
│       ├── build.gradle.kts
│       ├── google-services.json  ← ALMASHTIRING
│       └── src/main/...
├── ios-agent/                  ← iOS (Swift/SwiftUI)
│   ├── README.md
│   ├── NasiyaGuardAgent.xcodeproj/
│   └── NasiyaGuardAgent/
│       ├── Info.plist
│       ├── App/...
│       ├── Data/...
│       ├── Services/...
│       └── UI/...
├── src/                        ← Next.js MDM server
├── prisma/                     ← Database schema
└── MOBILE_AGENTS.md            ← Bu fayl
```
