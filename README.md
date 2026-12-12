# IMEI Check & Device Verification Platform (Uzbekistan)

O'zbekiston bozori uchun **IMEI Tekshiruv va Nasiya/Kredit Xavfini Aniqlash Platformasi** (O'zbek, Rus va Ingliz tillarida; standart til — O'zbek tili).

## Core Architecture & Legal Model

Because direct public APIs to private banks and installment providers are restricted, the platform uses a **Store-Verified Registry + Buyer Anti-Fraud Checklist**.

Who can do what:

| Role | Where | Can do |
|---|---|---|
| Buyers, street phone shops | `/` (no account), Telegram bot, `/b2b` API | Check an IMEI only. They cannot add or change data. |
| Installment / credit stores | `/partner` (IMEI cabinet), `/mdm` (NasiyaGuard MDM) | Add IMEIs sold on installment, mark them `PAID_OFF`, and check. |
| Admin | `/admin` (not linked in the public nav), `/mdm/super-admin` | Verify stores and review records from stores that are not verified yet. |

1. **Installment Store Registry (`/partner`)**: stores sign up themselves. Records from a store that is not verified stay `PENDING` and are hidden from buyers. They go live once an admin verifies the store; after that, the store's new records are approved at once.
2. **NasiyaGuard MDM (`/mdm`)**: enrolling a device pushes it to the registry at once (see below).
3. **Clear Legal Disclaimer**: every check states that results reflect store-entered records only, and shows an interactive 5-step buyer checklist.
4. **Telegram Bot (`/api/telegram`)**: built with `grammy`; it uses the same lookup engine and database as the web app and can only check.

There is no public report form. Only verified installment stores write to the database.

### Safeguards

- **Store sign-up needs a tax ID** (STIR, 9 digits, or PINFL, 14). The admin checks it before verifying the store.
- **Dual-SIM phones**: a record can hold `imei2`. A check by either IMEI finds it (web, bot, Zero-PII, MDM sync).
- **Serial number**: a record can hold `serialNumber` (optional for stores, sent automatically by MDM sync). A buyer can search by serial on the home page (`/api/imei/check?serial=`). It finds the phone even when the IMEI was rewritten. Only approved records match. A miss does not mean the phone is clean, so the UI says to check the IMEI too.
- **Check alerts for stores**: when a buyer checks an IMEI that a store still has on installment, the check shows in
  the store's `/partner` cabinet. With `TELEGRAM_BOT_TOKEN` set, the store can link Telegram and get a message
  (one per record per 10 minutes).
- **Disputes**: on an installment/danger result the phone owner can dispute the record (`POST /api/disputes`).
  The admin sees it in `/admin`, and can close it or reject the record.
- **Store mistakes**: a store can delete its own record (wrong IMEI) from `/partner`.
- **Rate limits** (per IP, in memory, single pm2 instance): check 30/min, login 10/10 min, register 5/h,
  disputes 5/h, Zero-PII 120/min.
- **Barcode scan**: on browsers with `BarcodeDetector` (Chrome/Android, Edge) the home page can read the IMEI
  barcode with the camera. Other browsers type the IMEI as before.
- **MDM sync retry**: if a push to the registry fails, the device is marked `registrySynced=false` and retried
  every 5 minutes (`nasiyaguard-mdm/src/instrumentation.ts`).
- **Backups**: the deploy installs a daily `pg_dumpall` at 03:15 into `/var/backups/imei` (kept 7 days), plus a
  snapshot before every schema push. They are on the same disk, so copy them off the server too.

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Light & Dark mode, UZ/RU/EN localization.
- **Backend & ORM:** Next.js API Routes + Prisma ORM (`PostgreSQL`). Includes an automatic local JSON fallback store (`.local-demo-db.json`, enabled when `ENABLE_DEMO_FALLBACK=true` in development) so you can immediately run and test all flows even before starting PostgreSQL.
- **Bot:** `grammy` Telegram webhook handler at `/api/telegram`.

## Quick Start

### 1. Install Dependencies & Generate Prisma Client

```bash
npm install
npx prisma generate
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```env
DATABASE_URL="postgresql://postgres:postgres_password@localhost:5432/imei_uz?schema=public"
AUTH_SECRET="change-this-to-a-long-random-secret"
TELEGRAM_BOT_TOKEN=""
TELEGRAM_WEBHOOK_SECRET=""
ENABLE_DEMO_FALLBACK="true"
```

### 3. Start PostgreSQL & Seed Database (Recommended for Production / DB Mode)

```bash
docker compose up -d
npx prisma db push
npx prisma db seed
```

> **Note:** If PostgreSQL is not running locally yet and `ENABLE_DEMO_FALLBACK="true"`, the app automatically initializes `.local-demo-db.json` with the exact same 12+ seeded IMEIs, partner stores, and demo accounts so you can test right away!

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Demo Credentials & Test Accounts

- **Partner Store Account:** `malika@smartstore.uz` / `Partner123!`
- **Admin Moderator Account:** `admin@imeicheck.uz` / `Admin123!`

In development only, the landing page (`/`) shows one-click sample IMEI buttons covering Clean,
Installment / Nasiya, Stolen / Lost / MDM Locked and Paid Off. They are hidden in production builds
because the seed IMEIs are fake and production has no seed data.

## Telegram Bot Setup (`/api/telegram`)

1. Create a bot with `@BotFather` and put its token in `TELEGRAM_BOT_TOKEN`.
2. Deploy or expose your Next.js app over HTTPS (e.g. ngrok or Vercel).
3. Register the webhook:
   ```bash
   curl -X POST "https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook" \
     -d "url=https://<YOUR_DOMAIN>/api/telegram"
   ```
4. Supported bot actions:
   - `/start` — Bilingual UZ/RU welcome message with inline buttons (`🔍 IMEI Tekshirish`, `🏪 Nasiya do'konlari uchun`, brand guides, `ℹ️ *#06# Qo'llanma`, `🛡️ 5 Qadam Checklist`)
   - Sending any 15-digit IMEI — runs Luhn validation + DB lookup + returns formatted status card.

## NasiyaGuard MDM → IMEI Registry (instant credit detection)

`nasiyaguard-mdm/` is the store-side MDM (served at `/mdm`). When a store enrolls a phone sold on
installment, the MDM immediately pushes it to `POST /api/v1/registry/sync` (header `x-api-key` =
`REGISTRY_SYNC_API_KEY`). A buyer who checks that IMEI on the site sees:

| MDM device state | Registry status | Buyer verdict |
|---|---|---|
| ACTIVE / WARNING | `INSTALLMENT` | 🟡 Nasiyada |
| LOCKED | `MDM_LOCKED` | 🔴 Xavfli |
| PAID_OFF (full payment via Click/Payme or manual) | `PAID_OFF` | 🟢 Toza |

Only IMEI, model and the store's business name/phone are sent — never customer name or phone.

### Production accounts (no demo seed in production)

```bash
npx tsx scripts/create-admin.ts <email> <password>                                   # IMEI moderator
cd nasiyaguard-mdm
npx tsx scripts/create-account.ts superadmin <email> <password>
npx tsx scripts/create-account.ts store <email> <password> "<store>" "<owner>" <phone> [city]
```

Click webhook: `https://<domain>/mdm/api/webhooks/click` · Payme: `https://<domain>/mdm/api/webhooks/payme`
(`merchant_trans_id` / `account.imei` = device IMEI). Set `CLICK_SECRET_KEY` / `PAYME_SECRET_KEY` — without them
production rejects every webhook.

## Verification Commands

```bash
npm run typecheck
npm test
npm run build
```
