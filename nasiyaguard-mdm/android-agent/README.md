# NasiyaGuard Android Agent

Nasiya do'konlari uchun Android MDM agenti. Qurilmani ro'yxatdan o'tkazadi, server bilan har 5 daqiqada muloqot qiladi va to'lov muddati o'tganda ekranni bloklaydi.

## Tezkor boshlash

```bash
# 1. JDK 17 kerak (JAVA_HOME). Gradle o'zi yuklanadi:
./gradlew assembleDebug

# 2. Android Studio-da oching
File → Open → nasiyaguard-mdm/android-agent

# 3. Push kerak bo'lsa: Firebase'dan olingan google-services.json ni app/ ga qo'ying.
# Busiz ham ishlaydi: ekran yoqilganda yoki 5 daqiqada bir so'raydi

# 4. Qurilmani ulang va ishga tushiring
Run → Run 'app'
```

## Talablar

| Talab | Versiya |
|---|---|
| Android Studio | Hedgehog 2023.1.1+ |
| Gradle | 8.7 (wrapper orqali) |
| Kotlin | 1.9.22 |
| Min SDK | 28 (Android 9) |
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
│   ├── ProvisioningActivity.kt # Setup wizard oynalari va mijoz roziligi
│   └── viewmodel/
│       └── EnrollViewModel.kt
├── policy/
│   └── AgentPolicy.kt         # Cheklovlar, qulf, ozod qilish (Device Owner)
├── service/
│   ├── HeartbeatService.kt    # Foreground service, 5-daqiqalik polling
│   └── AgentUpdater.kt        # O'zini yangilash (Device Owner)
├── receiver/
│   ├── MyDeviceAdminReceiver.kt
│   └── BootReceiver.kt
├── fcm/
│   └── NasiyaFcmService.kt    # Firebase push buyruqlar
└── util/
    ├── ImeiUtil.kt
    └── Money.kt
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
Ekran yoqilganda va internet qaytganda ham darhol so'raydi
       ↓
Holat LOCKED yoki lockAt muddati o'tdi (internetsiz ham): qulf ekrani (lock task mode), qayta yoqilganda ham birinchi ochiladi
Holat ACTIVE: ochiladi
Holat PAID_OFF yoki do'kon qurilmani o'chirdi: darhol ochiladi, 24 soatdan keyin
barcha cheklovlar va Device Owner butunlay olib tashlanadi
```

## Firebase sozlash

1. [Firebase Console](https://console.firebase.google.com) → Yangi loyiha → `nasiyaguard-mdm`
2. Android ilovasi qo'shish → Package: `uz.nasiyaguard.agent`
3. `google-services.json` ni yuklab oling → `app/` ga joylashtiring
4. FCM server kalitini MDM serveriga qo'shing (keyinroq — serverdan push yuborish uchun)

## Imzolash (Release APK)

Kalit bir marta yaratiladi. Yo'qolsa, o'rnatilgan agentlarni yangilab bo'lmaydi: zaxira nusxasini boshqa joyda saqlang.

```bash
keytool -genkeypair -v -keystore nasiyaguard-release.jks -alias nasiyaguard -keyalg RSA -keysize 4096 -validity 10000
```

`android-agent/keystore.properties` (git'ga tushmaydi):

```
storeFile=nasiyaguard-release.jks
storePassword=...
keyAlias=nasiyaguard
keyPassword=...
```

`./gradlew assembleRelease` natijasi: `app/build/outputs/apk/release/app-release.apk`. Bu fayl bo'lmasa, APK imzosiz chiqadi.

## APK tarqatish

1. `app/build.gradle.kts` da `versionCode` ni oshiring.
2. `./publish.sh` APK'ni yig'adi va `build/publish/` ga `agent.apk` hamda `agent.json` ni yozadi.
3. Ikkala faylni serverdagi `ANDROID_AGENT_DIR` papkasiga ko'chiring: avval `agent.apk`, keyin `agent.json`.

Serverni qayta ishga tushirish kerak emas. Yangi telefonlar QR orqali shu APK'ni o'rnatadi, ishlab turganlari o'zi
yangilanadi. Papka bo'sh bo'lsa, panel QR yaratmaydi.
