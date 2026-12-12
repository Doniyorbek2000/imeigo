# NasiyaGuard Android Agent

Nasiya do'konlari uchun Android MDM agenti. Qurilmani ro'yxatdan o'tkazadi, server bilan har 5 daqiqada muloqot qiladi va to'lov muddati o'tganda ekranni bloklaydi.

## Tezkor boshlash

```bash
# 1. gradle-wrapper.jar ni yuklab oling (bir marta)
./gradlew wrapper --gradle-version=8.7
# YOKI Android Studio'da "Gradle Sync" bosing — avtomatik yuklanadi

# 2. Android Studio-da oching
File → Open → nasiyaguard-mdm/android-agent

# 3. google-services.json ni almashtiring
# Firebase Console → loyiha → Android app → google-services.json ni
# app/ papkasiga joylashtiring

# 4. Qurilmani ulang va ishga tushiring
Run → Run 'app'
```

## Talablar

| Talab | Versiya |
|---|---|
| Android Studio | Hedgehog 2023.1.1+ |
| Gradle | 8.7 (wrapper orqali) |
| Kotlin | 1.9.22 |
| Min SDK | 24 (Android 7.0) |
| Target SDK | 34 (Android 14) |
| Java | 17 |

## Arxitektura

```
app/src/main/java/uz/nasiyaguard/agent/
├── NasiyaGuardApp.kt          # Application — URL tiklash, servis ishga tushirish
├── data/
│   ├── model/Models.kt        # Barcha DTO va enum lar
│   ├── network/
│   │   ├── ApiService.kt      # Retrofit interfeysi
│   │   └── ApiClient.kt       # OkHttp singleton, dinamik base URL
│   ├── local/
│   │   ├── PrefsKeys.kt       # DataStore kalitlari
│   │   └── AgentDataStore.kt  # Typed reads/writes
│   └── repository/
│       └── AgentRepository.kt # Yagona ma'lumot manbai
├── ui/
│   ├── MainActivity.kt        # Ro'yxatdan o'tkazish ekrani
│   ├── LockActivity.kt        # To'liq ekran bloklash
│   ├── QrScanActivity.kt      # QR kod skanerlash
│   └── viewmodel/
│       ├── EnrollViewModel.kt
│       └── DashboardViewModel.kt
├── service/
│   └── HeartbeatService.kt    # Foreground service, 5-daqiqalik polling
├── receiver/
│   ├── MyDeviceAdminReceiver.kt
│   └── BootReceiver.kt
├── fcm/
│   └── NasiyaFcmService.kt    # Firebase push buyruqlar
└── util/
    └── ImeiUtil.kt
```

## Asosiy oqim

```
Do'kon → Dashboard → "QR yaratish" tugmasi
       ↓
Android qurilma (zavod reset) → QR skanerlash
       ↓
NasiyaGuard o'rnatiladi (Device Owner provisioning)
       ↓
POST /api/device/enroll  {enrollmentCode, imei, fcmToken}
       ↓
Har 5 daqiqada GET /api/device/status?code=...&battery=...&lat=...&lon=...
       ↓
To'lov kechiksa: LOCK buyrug'i → LockActivity + DevicePolicyManager.lockNow()
To'lov bajarilsa: UNLOCK buyrug'i → LockActivity.finish() → ACTIVE
```

## Firebase sozlash

1. [Firebase Console](https://console.firebase.google.com) → Yangi loyiha → `nasiyaguard-mdm`
2. Android ilovasi qo'shish → Package: `uz.nasiyaguard.agent`
3. `google-services.json` ni yuklab oling → `app/` ga joylashtiring
4. FCM server kalitini MDM serveriga qo'shing (keyinroq — serverdan push yuborish uchun)

## Imzolash (Release APK)

```bash
# 1. Keystore yarating (bir marta)
keytool -genkey -v -keystore nasiyaguard-release.jks \
  -alias nasiyaguard -keyalg RSA -keysize 2048 -validity 10000

# 2. app/build.gradle.kts ga qo'shing
signingConfigs {
    create("release") {
        storeFile     = file("nasiyaguard-release.jks")
        storePassword = System.getenv("KEYSTORE_PASSWORD")
        keyAlias      = "nasiyaguard"
        keyPassword   = System.getenv("KEY_PASSWORD")
    }
}

# 3. Build
./gradlew assembleRelease
# APK: app/build/outputs/apk/release/app-release.apk
```

## APK tarqatish

Release APK ni MDM server URL siga joylang:
```
https://releases.nasiyaguard.uz/agent/nasiyaguard-agent-latest.apk
```
Bu URL provisioning QR JSON ichida `PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION` sifatida ishlatiladi.
