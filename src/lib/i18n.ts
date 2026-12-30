import type { SeedImeiStatus } from "./seed-data";
import { APP_STRINGS, type AppStrings } from "./i18n-app";
import { transliterateDeep } from "./uz-cyrillic";

export type Locale = "uz" | "uz-Cyrl" | "ru" | "en";

export const LOCALES: readonly Locale[] = ["uz", "uz-Cyrl", "ru", "en"];

/** Language pickers: short badge label and the language's own name. */
export const LOCALE_OPTIONS: ReadonlyArray<{ code: Locale; label: string; name: string }> = [
  { code: "uz", label: "O'Z", name: "O'zbekcha" },
  { code: "uz-Cyrl", label: "ЎЗ", name: "Ўзбекча" },
  { code: "ru", label: "РУ", name: "Русский" },
  { code: "en", label: "EN", name: "English" },
];

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export const DEFAULT_LOCALE: Locale = "uz";

const LOCALE_TAGS: Record<Locale, string> = { uz: "uz-Latn-UZ", "uz-Cyrl": "uz-Cyrl-UZ", ru: "ru-RU", en: "en-GB" };

/** Numeric date + time; ICU's "medium" uz style renders as "2026 M11 30", so stay numeric. */
export function formatDateTime(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(LOCALE_TAGS[locale], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export interface Dictionary {
  /** Installed-app screens: see i18n-app.ts. */
  app: AppStrings;
  brandName: string;
  brandTagline: string;
  nav: {
    home: string;
    partner: string;
    mainLabel: string;
    /** Banner while the device has no internet: saved screens and data are shown. */
    offline: string;
    footerLabel: string;
    themeToggle: string;
    menuToggle: string;
    settings: string;
    login: string;
    /** Shown in place of "Sign in" once signed in: opens the cabinet of the account's role. */
    account: string;
  };
  /** /login: the user picks who they are, then signs in or registers in that section. */
  roles: {
    pageTitle: string;
    pageSubtitle: string;
    loginBtn: string;
    registerBtn: string;
    /** Order on the page: user, store (phone sales and installment in one account). */
    cards: Array<{ id: "user" | "partner"; title: string; who: string; points: string[]; signInWith: string }>;
    differenceTitle: string;
    difference: string;
    noAccountNeeded: string;
  };
  /** Human label for each record status (the raw enum stays in the API). */
  statusLabels: Record<SeedImeiStatus, string>;
  hero: {
    badge: string;
    title: string;
    titleAccent: string;
    subtitle: string;
    placeholder: string;
    checkBtn: string;
    checkingBtn: string;
    quickSamples: string;
    luhnValid: string;
    luhnInvalid: string;
    modeImei: string;
    modeSerial: string;
    serialPlaceholder: string;
    serialHint: string;
    serialInvalid: string;
    serialNotFound: string;
    luhnIncomplete: string;
    scanBtn: string;
    scanTitle: string;
    scanHint: string;
    scanUnsupported: string;
    scanClose: string;
    scanPhoto: string;
    scanTorch: string;
    scanStarting: string;
    scanNoCode: string;
    scanReadingPhoto: string;
    scanCameraDenied: string;
    appScanTitle: string;
    appScanHint: string;
    appTypeLabel: string;
    whereImei: string;
    whereImeiHint: string;
    recentTitle: string;
    recentClear: string;
    disclaimerTitle: string;
    disclaimerText: string;
  };
  howToModal: {
    title: string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    close: string;
  };
  result: {
    cleanBadge: string;
    cleanTitle: string;
    cleanDesc: string;
    installmentBadge: string;
    installmentTitle: string;
    installmentDesc: string;
    dangerBadge: string;
    dangerTitle: string;
    dangerDesc: string;
    paidOffBadge: string;
    paidOffTitle: string;
    paidOffDesc: string;
    overdueBadge: string;
    overdueTitle: string;
    overdueDesc: string;
    adviceTitle: string;
    cleanAdvice: string;
    installmentAdvice: string;
    dangerAdvice: string;
    paidOffAdvice: string;
    overdueAdvice: string;
    copyImei: string;
    copiedImei: string;
    deviceSpecs: string;
    modelUnknown: string;
    tac: string;
    recordDetails: string;
    source: string;
    storeName: string;
    reportedDate: string;
    contractNumber: string;
    notes: string;
    contact: string;
    checklistTitle: string;
    checkAnother: string;
    sourceMdm: string;
    sourcePartner: string;
    sourceCommunity: string;
    callStore: string;
    /** "{count}" is replaced with the number of closed contracts */
    paidOffHistory: string;
    soldByStore: string;
    notFoundBadge: string;
    notFoundTitle: string;
    notFoundDesc: string;
    notFoundWarningTitle: string;
    notFoundWarning: string;
    ownerRegistered: string;
    summaryCredit: string;
    summaryTheft: string;
    summaryRecords: string;
    summaryNone: string;
    summaryActive: string;
    summaryOverdue: string;
    summaryClosed: string;
    summaryReported: string;
    summaryTimes: string;
    dualSimHint: string;
    imeiNumber: string;
    checkedAt: string;
    /** Pill next to the check time: the lookup itself went through. */
    checkedOk: string;
    /** Prefix of the Wikimedia photo credit, e.g. "Surat". */
    photoCredit: string;
    share: string;
    copied: string;
    shareText: string;
    serverError: string;
    imeiLabel: string;
    disputeOpen: string;
    disputeTitle: string;
    disputeDesc: string;
    disputePhone: string;
    disputeMessage: string;
    disputeSubmit: string;
    disputeSent: string;
    disputeError: string;
  };
  howItWorks: Array<{ title: string; desc: string }>;
  home: {
    trustChips: string[];
    featuresHeading: string;
    /** Order: partner registry, MDM, verified stores only, buyer checklist. */
    features: Array<{ title: string; desc: string }>;
    verdictHeading: string;
    /** Order: clean, installment, overdue, danger, paid off. */
    verdicts: Array<{ title: string; desc: string }>;
    howHeading: string;
    rolesHeading: string;
    buyerRole: { title: string; desc: string };
    storeRole: { title: string; desc: string; cta: string };
    faqHeading: string;
    /** Visible on the home page and mirrored into FAQPage JSON-LD, so keep both in sync. */
    faq: Array<{ q: string; a: string }>;
  };
  checklistItems: Array<{ id: string; title: string; detail: string }>;
  partnerPage: {
    title: string;
    subtitle: string;
    loginTab: string;
    registerTab: string;
    demoCredentials: string;
    email: string;
    loginId: string;
    password: string;
    name: string;
    storeName: string;
    city: string;
    phone: string;
    address: string;
    loginBtn: string;
    registerBtn: string;
    logoutBtn: string;
    verifiedBadge: string;
    pendingBadge: string;
    statsTotal: string;
    statsActive: string;
    statsPaidOff: string;
    statsChecks: string;
    addSingleTitle: string;
    bulkTitle: string;
    bulkHint: string;
    markPaidOff: string;
    paidOffLabel: string;
    recordsTitle: string;
    mdmHint: string;
    mdmCardTitle: string;
    mdmCardText: string;
    mdmCardBtn: string;
    stockCardTitle: string;
    stockCardText: string;
    stockCardBtn: string;
    walletCardTitle: string;
    walletCardText: string;
    lostCardTitle: string;
    lostCardText: string;
    taxId: string;
    imei2Placeholder: string;
    serialPlaceholder: string;
    deleteRecord: string;
    deleteConfirm: string;
    alertsTitle: string;
    alertsHint: string;
    alertsEmpty: string;
    telegramConnect: string;
    telegramConnected: string;
    telegramUnavailable: string;
    imeiLabel: string;
    imeiPlaceholder: string;
    statusLabel: string;
    statusSold: string;
    contractLabel: string;
    noteLabel: string;
    notePlaceholder: string;
    addBtn: string;
    bulkBtn: string;
    colModel: string;
    colContract: string;
    colStatus: string;
    colChecks: string;
    colAction: string;
    addedActive: string;
    addedPending: string;
    insufficientFunds: string;
    duplicateRecord: string;
    /** "{created}" and "{errors}" are replaced with counts */
    bulkResult: string;
    recordsEmpty: string;
    actionFailed: string;
  };
  b2b: {
    badge: string;
    title: string;
    introBefore: string;
    introAfter: string;
    features: Array<{ title: string; desc: string }>;
    sandboxTitle: string;
    presetInstallment: string;
    presetBlocked: string;
    presetClean: string;
    imeiPlaceholder: string;
    keyLabel: string;
    keyPlaceholder: string;
    keyNote: string;
    runBtn: string;
    running: string;
    curlTitle: string;
    copy: string;
    copied: string;
    requestFailed: string;
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    registerTitle: string;
    registerSubtitle: string;
    panelTitle: string;
    panelText: string;
    sectionStore: string;
    sectionAccount: string;
    showPassword: string;
    hidePassword: string;
    passwordHint: string;
    taxIdHint: string;
    submitting: string;
    noAccount: string;
    haveAccount: string;
    reviewNote: string;
    errInvalid: string;
    errEmailExists: string;
    errTooMany: string;
    errNotPartner: string;
    errNotAdmin: string;
    adminApprovalWait: string;
    adminApprovalDenied: string;
    adminApprovalExpired: string;
    errGeneric: string;
    errTaxId: string;
    adminTitle: string;
    adminSubtitle: string;
    adminBtn: string;
    benefits: string[];
  };
  adminPage: {
    title: string;
    subtitle: string;
    loginHint: string;
    statsChecksToday: string;
    statsFlagged: string;
    statsPending: string;
    statsPartners: string;
    pendingReportsTitle: string;
    partnersTitle: string;
    approve: string;
    reject: string;
    verifyPartner: string;
    revokePartner: string;
    noPending: string;
    disputesTitle: string;
    noDisputes: string;
    resolveDispute: string;
    rejectRecord: string;
    rejectRecordConfirm: string;
    taxIdLabel: string;
    colStore: string;
    colCityContact: string;
    colOwner: string;
    colRecords: string;
    proof: string;
    ownerReport: string;
    noPartners: string;
    statusVerified: string;
    statusPending: string;
  };
  /** Store app only: shown on start when Play Market / App Store has a newer version than the installed one. */
  appUpdate: {
    title: string;
    text: string;
    forceText: string;
    button: string;
    later: string;
  };
  /** PWA install banner: Android uses the browser prompt, iOS gets Share > Add to Home Screen steps. */
  install: {
    title: string;
    desc: string;
    button: string;
    iosHint: string;
    dismiss: string;
    guideLink: string;
    pageTitle: string;
    pageIntro: string;
    playText: string;
    playButton: string;
    installedTitle: string;
    installedText: string;
    readyTitle: string;
    androidTitle: string;
    androidSteps: string[];
    iosTitle: string;
    iosSteps: string[];
    inAppTitle: string;
    inAppText: string;
    inAppDetected: string;
    copyLink: string;
    copied: string;
    updateTitle: string;
    updateText: string;
    yourDevice: string;
  };
  footer: {
    legal: string;
    privacy: string;
    uzimeiNote: string;
  };
  /** "Mening telefonlarim": owners save their own IMEIs and report theft in one tap. */
  myPhones: {
    navLink: string;
    title: string;
    subtitle: string;
    stats: { total: string; saved: string; reported: string };
    intro: string;
    authTitle: string;
    authIntro: string;
    tabLogin: string;
    tabRegister: string;
    phoneLabel: string;
    phoneHint: string;
    nameLabel: string;
    passwordLabel: string;
    loginBtn: string;
    registerBtn: string;
    loading: string;
    sendCode: string;
    codeLabel: string;
    codeSent: string;
    resendCode: string;
    forgotLink: string;
    resetTitle: string;
    resetIntro: string;
    newPasswordLabel: string;
    resetBtn: string;
    backToLogin: string;
    loginIdLabel: string;
    loginIdHint: string;
    emailLabel: string;
    emailHint: string;
    accountTitle: string;
    accountPhone: string;
    accountEmail: string;
    emailNone: string;
    emailAdd: string;
    emailChange: string;
    emailRemove: string;
    emailSave: string;
    emailSaved: string;
    emailRemoved: string;
    installTitle: string;
    installText: string;
    accDeleteTitle: string;
    accDeleteText: string;
    accDeleteStart: string;
    accDeletePasswordLabel: string;
    accDeleteConfirm: string;
    accDeleted: string;
    logout: string;
    addTitle: string;
    addOtherTitle: string;
    addOtherIntro: string;
    holderNameLabel: string;
    holderPhoneLabel: string;
    backupPhoneLabel: string;
    backupPhoneHint: string;
    backupMissing: string;
    backupTag: string;
    backupAdd: string;
    backupEdit: string;
    contracts: { title: string; buyer: string; guarantor: string; text: string; agree: string; getCode: string; code: string; sign: string; resend: string; signed: string; changed: string };
    installments: { title: string; soldAt: string; price: string; downPayment: string; store: string; remaining: string; next: string; overdue: string; payWith: string; schedule: string; paid: string; paidOff: string; locked: string; noOnline: string; paidBack: string };
    details: string;
    backupSave: string;
    backupCancel: string;
    backupSaved: string;
    priceNote: string;
    topupLink: string;
    holderTag: string;
    imeiLabel: string;
    imeiHint: string;
    imei2Label: string;
    serialLabel: string;
    labelLabel: string;
    labelPlaceholder: string;
    addBtn: string;
    scanToFill: string;
    empty: string;
    statusProtected: string;
    statusPending: string;
    statusPublished: string;
    statusRejected: string;
    reportedAs: string;
    reportBtn: string;
    reportTitle: string;
    stolen: string;
    lost: string;
    descLabel: string;
    descPlaceholder: string;
    caseLabel: string;
    consent: string;
    sendReport: string;
    cancel: string;
    reportSent: string;
    foundBtn: string;
    foundConfirm: string;
    foundDone: string;
    deleteBtn: string;
    deleteConfirm: string;
    deletePrice: string;
    checkBtn: string;
    passportBtn: string;
    passportTitle: string;
    passportHint: string;
    added: string;
    deleted: string;
    /** Second-hand sale: the buyer moves a phone another account saved, with the old owner's SMS code. */
    transfer: {
      ownedTitle: string;
      ownedText: string;
      sendBtn: string;
      sentTo: string;
      codeLabel: string;
      confirmBtn: string;
      priceNote: string;
      done: string;
      reportOpen: string;
      previousOwners: string;
      storeLink: string;
      storeLinkText: string;
    };
    /** The seller registers a phone to a customer by number and name; the customer's SMS code confirms it. */
    handover: {
      title: string;
      steps: [string, string, string];
      text: string;
      imeiLabel: string;
      phoneLabel: string;
      nameLabel: string;
      sendBtn: string;
      sentTo: string;
      codeLabel: string;
      confirmBtn: string;
      priceNote: string;
      done: string;
      newAccountHint: string;
      historyTitle: string;
      historyEmpty: string;
      statusLabel: string;
      cash: string;
      installment: string;
      installmentText: string;
      installmentBtn: string;
      mdmText: string;
      mdmBtn: string;
      labelOnlyText: string;
      installmentDone: string;
      installmentList: string;
    };
    errors: Record<"INVALID_PHONE" | "INVALID_NAME" | "INVALID_PASSWORD" | "PHONE_EXISTS" | "INVALID_LOGIN" | "RATE_LIMITED" | "INVALID_EMAIL" | "EMAIL_EXISTS" | "INVALID_CODE" | "CODE_COOLDOWN" | "CODE_LIMIT" | "SMS_FAILED" | "INVALID_IMEI" | "INVALID_IMEI2" | "INVALID_SERIAL" | "INVALID_HOLDER_NAME" | "INVALID_HOLDER_PHONE" | "INVALID_BACKUP_PHONE" | "SAME_BACKUP_PHONE" | "INSUFFICIENT_FUNDS" | "DUPLICATE" | "OWNED_BY_OTHER" | "NOT_OWNED" | "ALREADY_YOURS" | "OWNER_UNREACHABLE" | "ALREADY_THEIRS" | "SELF" | "LIMIT" | "INVALID_DESCRIPTION" | "CONSENT_REQUIRED" | "ALREADY_REPORTED" | "REPORT_OPEN" | "WRONG_PASSWORD" | "GENERIC", string>;
  };
  /** Owner reports a stolen/lost phone; admin approves before buyers see it. */
  report: {
    navLink: string;
    homeCta: string;
    title: string;
    intro: string;
    steps: string[];
    statusLabel: string;
    stolen: string;
    lost: string;
    imeiLabel: string;
    imeiHint: string;
    phoneLabel: string;
    phoneHint: string;
    descLabel: string;
    descPlaceholder: string;
    caseLabel: string;
    caseHint: string;
    consent: string;
    submit: string;
    sentTitle: string;
    sentText: string;
    another: string;
    /** Report without an IMEI: matched by the numbers and SMS-proven, else sent to an admin. */
    noImeiToggle: string;
    withImeiToggle: string;
    noImeiHint: string;
    modelLabel: string;
    modelPlaceholder: string;
    ownerNameLabel: string;
    extraPhoneLabel: string;
    extraPhoneHint: string;
    codeSentTo: string;
    codeLabel: string;
    confirmBtn: string;
    noSmsBtn: string;
    autoTitle: string;
    autoText: string;
    ticketText: string;
    errors: Record<"INVALID_IMEI" | "INVALID_STATUS" | "INVALID_PHONE" | "INVALID_EXTRA_PHONE" | "INVALID_DESCRIPTION" | "INVALID_MODEL" | "INVALID_NAME" | "CONSENT_REQUIRED" | "INVALID_CODE" | "CODE_COOLDOWN" | "CODE_LIMIT" | "SMS_FAILED" | "RATE_LIMITED" | "GENERIC", string>;
  };
}

const BASE_DICTIONARIES: Record<Exclude<Locale, "uz-Cyrl">, Dictionary> = {
  uz: {
    app: APP_STRINGS.uz,
    brandName: "IMEGO",
    brandTagline: "Nasiya, kredit va blok xavfini tekshirish platformasi",
    nav: {
      home: "Tekshirish",
      partner: "Hamkor do'konlar",
      mainLabel: "Asosiy menyu",
      offline: "Internet yo'q. Oxirgi saqlangan ma'lumotlar ko'rsatilmoqda.",
      footerLabel: "Pastki menyu",
      themeToggle: "Yorug' / qorong'i rejim",
      menuToggle: "Menyuni ochish / yopish",
      settings: "Sozlamalar",
      login: "Kirish",
      account: "Kabinet",
    },
    roles: {
      pageTitle: "Kim sifatida kirasiz?",
      pageSubtitle: "Bo'limni tanlang. Har bir bo'limning o'z kirish va ro'yxatdan o'tish oynasi bor.",
      loginBtn: "Kirish",
      registerBtn: "Ro'yxatdan o'tish",
      cards: [
        {
          id: "user",
          title: "Foydalanuvchi",
          who: "Telefon egasi yoki xaridor",
          points: [
            "Telefonlaringizni ro'yxatga olasiz",
            "Telefon yo'qolsa yoki o'g'irlansa, darhol belgilaysiz",
            "Telefon sizniki ekanini isbotlash oson bo'ladi",
          ],
          signInWith: "Telefon raqam va SMS kod bilan",
        },
        {
          id: "partner",
          title: "Do'kon",
          who: "Telefon sotadigan va nasiyaga beradigan do'kon",
          points: [
            "Sotilgan telefon IMEI'sini bazaga kiritadi, to'lov yopilganda belgilaydi",
            "Nasiya savdo: to'lov kechiksa telefonni masofadan bloklaydi (NasiyaGuard)",
            "Hammasi bitta hisobda; admin do'konni tasdiqlagach ochiladi",
          ],
          signInWith: "Email va parol bilan",
        },
      ],
      differenceTitle: "Bitta do'kon hisobi",
      difference:
        "Telefon do'koni va nasiya savdo bitta hisobda. Kabinetda telefonni bazaga yozasiz, \"Nasiya savdo\" tugmasi esa NasiyaGuard panelini qayta parolsiz ochadi.",
      noAccountNeeded: "IMEI tekshirish uchun ro'yxatdan o'tish shart emas.",
    },
    statusLabels: {
      CLEAN: "Toza",
      INSTALLMENT: "Nasiyada",
      STOLEN: "O'g'irlangan",
      LOST: "Yo'qolgan",
      MDM_LOCKED: "MDM bloklangan",
      PAID_OFF: "To'lovi yopilgan",
    },
    hero: {
      badge: "Nasiya do'konlari kiritgan baza",
      title: "Xavfsiz xarid qiling.",
      titleAccent: "Avval IMEI ni tekshiring!",
      subtitle:
        "O'zbekiston bozoridagi nasiya/kredit qarzdorligi, o'g'irlangan yoki MDM-bloklangan qurilmalar bo'yicha nasiya do'konlari kiritgan va admin tasdiqlagan bazadan tezkor tekshiruv.",
      placeholder: "15 xonali IMEI raqami",
      checkBtn: "Tekshirish",
      checkingBtn: "Tekshirilmoqda...",
      quickSamples: "Sinov uchun tayyor IMEI lar:",
      luhnValid: "Luhn nazorat raqami to'g'ri (15 raqam)",
      luhnInvalid: "Noto'g'ri IMEI nazorat raqami (Luhn xatosi)",
      modeImei: "IMEI",
      modeSerial: "Seriya raqami",
      serialPlaceholder: "Masalan: R58N12ABCDE",
      serialHint: "Seriya raqami qutida va Sozlamalar → Telefon haqida bo'limida yozilgan.",
      serialInvalid: "Seriya raqami 5–20 ta lotin harfi yoki raqamdan iborat bo'lishi kerak.",
      serialNotFound: "Bu seriya raqami bo'yicha nasiya yozuvi topilmadi. Do'konlar seriyani har doim kiritmaydi, shuning uchun IMEI bo'yicha ham tekshiring (*#06#).",
      luhnIncomplete: "15 ta raqam kiriting",
      scanBtn: "Kamera bilan skanerlash",
      scanTitle: "Shtrix-kodni skanerlash",
      scanHint: "Qutidagi yoki *#06# ekranidagi IMEI'ni ramkaga joylang. Masofa 15–20 sm.",
      scanUnsupported: "Bu brauzer skanerlashni qo'llamaydi. IMEI raqamini qo'lda kiriting.",
      scanClose: "Yopish",
      scanPhoto: "Rasmdan o'qish",
      scanTorch: "Chiroq",
      scanStarting: "Kamera ishga tushmoqda…",
      scanNoCode: "Rasmda IMEI topilmadi. IMEI raqami aniq ko'rinadigan qilib, yaqinroqdan va yorug' joyda qayta suratga oling.",
      scanReadingPhoto: "Rasm o'qilmoqda…",
      scanCameraDenied: "Kameraga ruxsat berilmadi. Brauzer sozlamalarida ruxsat bering yoki rasmdan o'qing.",
      appScanTitle: "Skanerlash",
      appScanHint: "Quti yoki *#06# ekranidagi shtrix-kod",
      appTypeLabel: "Yoki IMEI ni qo'lda kiriting",
      whereImei: "IMEI qayerda?",
      whereImeiHint: "*#06# tering, raqam ekranda chiqadi",
      recentTitle: "Oxirgi tekshiruvlar",
      recentClear: "Tozalash",
      disclaimerTitle: "Huquqiy ogohlantirish va shaffoflik",
      disclaimerText:
        "Natijalar faqat admin tasdiqlagan nasiya do'konlari va lombardlar tizimga kiritgan qaydlarni aks ettiradi. Banklar va xususiy nasiya kompaniyalarining yopiq bazalariga to'g'ridan-to'g'ri ulanish mavjud emas — shu bois sotib olishdan oldin telefonni o'zingiz ham tekshiring.",
    },
    howToModal: {
      title: "Telefondan IMEI raqamini qanday aniqlash mumkin?",
      step1Title: "1. Eng tezkor usul: *#06# tering",
      step1Desc:
        "Telefon qo'ng'iroqlar bo'limida *#06# kodini tering. Ekranda IMEI 1 (va dual-SIM bo'lsa IMEI 2) darhol chiqadi.",
      step2Title: "2. Sozlamalar orqali tekshirish",
      step2Desc:
        "iPhone: Settings → General → About. Android: Sozlamalar → Telefon haqida (About phone) → Holat / IMEI.",
      step3Title: "3. Quti va SIM-loto bilan solishtiring",
      step3Desc:
        "Ekrandagi IMEI raqami telefon qutisi va SIM-karta lotosidagi raqam bilan bir xil ekanligiga ishonch hosil qiling.",
      close: "Tushunarli",
    },
    result: {
      cleanBadge: "BAZADA SALBIY QAYD TOPILMADI",
      cleanTitle: "Salbiy qayd yo'q",
      cleanDesc: "Bu IMEI bo'yicha nasiya qarzi, o'g'irlik yoki blok qayd etilmagan.",
      installmentBadge: "NASIYA / KREDIT QAYDI MAVJUD",
      installmentTitle: "Faol nasiya bor",
      installmentDesc: "Hamkor do'kon bu telefon bo'yicha to'lanmagan nasiya borligini bildirgan.",
      dangerBadge: "XAVFLI: O'G'IRLANGAN / YO'QOLGAN",
      dangerTitle: "O'g'irlangan yoki yo'qolgan",
      dangerDesc: "Bu telefon o'g'irlangan yoki yo'qolgan deb xabar qilingan.",
      paidOffBadge: "KREDIT YOPILGAN",
      paidOffTitle: "Nasiya to'liq yopilgan",
      paidOffDesc: "Telefon nasiyada bo'lgan, do'kon to'liq to'langanini tasdiqlagan.",
      overdueBadge: "KREDIT MUDDATI O'TGAN",
      overdueTitle: "Nasiya to'lovi kechikkan",
      overdueDesc: "Do'kon to'lov kechikkanini bildirgan va telefonni masofadan bloklagan.",
      adviceTitle: "Tavsiya",
      cleanAdvice: "Do'konlar hamma telefonni kiritmaydi. Sotuvchidan quti va hujjatlarni so'rang, telefonni o'zingiz ham ko'rib chiqing.",
      installmentAdvice: "Nasiya yopilmaguncha sotib olmang: do'kon telefonni masofadan bloklashi mumkin.",
      dangerAdvice: "Bu telefonni sotib olmang: pulingiz ham, telefon ham qo'ldan ketishi mumkin.",
      paidOffAdvice: "Sotuvchidan egalik hujjatini so'rang va telefonni o'zingiz ham ko'rib chiqing.",
      overdueAdvice: "Qarz yopilmaguncha sotib olmang. Avval do'kon bilan bog'laning.",
      copyImei: "IMEI ni nusxalash",
      copiedImei: "IMEI nusxalandi",
      deviceSpecs: "Qurilma ma'lumotlari",
      modelUnknown: "Bu model qurilmalar bazamizda hali yo'q. Nasiya va o'g'irlik tekshiruviga bu ta'sir qilmaydi.",
      tac: "TAC kodi",
      recordDetails: "Baza qaydi tafsilotlari",
      source: "Manba",
      storeName: "Do'kon / Manba",
      reportedDate: "Kiritilgan sana",
      contractNumber: "Shartnoma / Ariza №",
      notes: "Izoh",
      contact: "Bog'lanish",
      checklistTitle: "Xaridor uchun firibgarlikka qarshi tekshiruv ro'yxati",
      checkAnother: "Boshqa IMEI tekshirish",
      sourceMdm: "Do'kon MDM tizimi tasdiqlagan",
      sourcePartner: "Hamkor do'kon kiritgan",
      sourceCommunity: "Foydalanuvchi xabari (admin tasdiqlagan)",
      callStore: "Do'konga qo'ng'iroq qilish",
      paidOffHistory: "Bu qurilma bo'yicha {count} ta avvalgi nasiya to'liq to'langan va yopilgan.",
      soldByStore: "Bu telefonni «{store}» do'koni {date} kuni sotgan (qonuniy savdo).",
      notFoundBadge: "IMEGO BAZASIDA TOPILMADI",
      notFoundTitle: "Bu IMEI IMEGO bazasida yo'q",
      notFoundDesc:
        "Bu telefonni na biror do'kon, na egasi IMEGO'da ro'yxatdan o'tkazgan, shuning uchun u haqida ma'lumot yo'q.",
      notFoundWarningTitle: "Bu xavfsiz degani emas",
      notFoundWarning: "Sotib olishdan oldin sotuvchidan quti va hujjatlarni so'rang.",
      ownerRegistered: "Bu telefon egasi tomonidan IMEGO'da ro'yxatdan o'tkazilgan.",
      summaryCredit: "Muddatli to'lov",
      summaryTheft: "O'g'irlik / yo'qolish",
      summaryRecords: "Platformadagi qaydlar",
      summaryNone: "Qayd yo'q",
      summaryActive: "Faol nasiya",
      summaryOverdue: "Muddati o'tgan",
      summaryClosed: "Yopilgan",
      summaryReported: "Xabar qilingan",
      summaryTimes: "{count} ta",
      dualSimHint: "Ikki SIM-kartali telefonda ikkala IMEI ni ham tekshiring.",
      imeiNumber: "IMEI raqami",
      checkedAt: "Tekshirilgan vaqt",
      checkedOk: "Ma'lumot muvaffaqiyatli tekshirildi",
      photoCredit: "Surat",
      share: "Natijani ulashish",
      copied: "Havola nusxalandi",
      shareText: "IMEI tekshiruv natijasi",
      serverError: "Tekshirishda xatolik. Internetni tekshirib, qayta urinib ko'ring.",
      imeiLabel: "Telefonning IMEI raqami",
      disputeOpen: "Bu qaydga e'tiroz bildirish",
      disputeTitle: "Qayd ustidan e'tiroz",
      disputeDesc: "Nasiya to'langan bo'lsa yoki IMEI xato kiritilgan bo'lsa yozing. Admin do'kon bilan tekshiradi va siz bilan bog'lanadi.",
      disputePhone: "Telefon raqamingiz",
      disputeMessage: "Nima noto'g'ri? (masalan: nasiya 2025-yil mart oyida to'liq to'langan)",
      disputeSubmit: "E'tirozni yuborish",
      disputeSent: "E'tirozingiz qabul qilindi. Admin tez orada siz bilan bog'lanadi.",
      disputeError: "Yuborib bo'lmadi. Telefon raqami va izohni tekshiring (kamida 10 belgi).",
    },
    howItWorks: [
      {
        title: "Do'konlar darhol kiritadi",
        desc: "Telefonni nasiyaga sotgan do'kon uni MDM panelida ro'yxatga oladi — shu zahoti bu yerda \"nasiyada\" deb ko'rinadi. To'lov yopilganda avtomatik \"kredit yopilgan\" bo'ladi.",
      },
      {
        title: "IMEI matematik tekshiriladi",
        desc: "15 xonali IMEI Luhn algoritmi bilan tekshiriladi, birinchi 8 raqam (TAC) orqali telefon modeli aniqlanadi.",
      },
      {
        title: "Xaridor tomonida tekshiruv",
        desc: "Bazada qayd bo'lmasa ham, pul berishdan oldin telefonni shaxsan tekshiring: iCloud/Google hisobidan chiqilgan, MDM profili yo'q, IMEI qutidagi bilan bir xil bo'lsin.",
      },
    ],
    home: {
      trustChips: ["Luhn + TAC tekshiruvi", "MDM bilan real vaqtda", "Xaridor ma'lumoti so'ralmaydi", "Bepul, 24/7"],
      featuresHeading: "Nima uchun IMEI tekshiruv?",
      features: [
        { title: "Hamkor do'konlar reestri", desc: "Nasiyaga sotgan do'konlar IMEI ni kiritadi va to'lov yopilganda \"kredit yopilgan\" deb belgilaydi." },
        { title: "NasiyaGuard MDM", desc: "Do'kon MDM tizimi bilan integratsiya: nasiyadagi telefon shu zahoti aniqlanadi." },
        { title: "Faqat tasdiqlangan do'konlar", desc: "Bazani faqat admin tekshirgan nasiya do'konlari to'ldiradi. Oddiy foydalanuvchi faqat tekshiradi." },
        { title: "Xaridor tekshiruv ro'yxati", desc: "Pul berishdan oldin telefonda o'zingiz bajaradigan 5 bandli tekshiruv." },
      ],
      verdictHeading: "Natija nimani anglatadi?",
      verdicts: [
        { title: "Toza", desc: "Bazada faol nasiya, blok yoki o'g'irlik qaydi yo'q. Baribir tekshiruv ro'yxatini bajaring." },
        { title: "Nasiyada", desc: "Telefon bo'yicha to'lanmagan nasiya bor. Yopilmaguncha sotib olmang — do'kon uni bloklashi mumkin." },
        { title: "Muddati o'tgan", desc: "Nasiya to'lovi kechikkan, do'kon telefonni bloklagan. Qarz yopilmaguncha sotib olmang." },
        { title: "Xavfli", desc: "O'g'irlangan yoki yo'qolgan deb belgilangan. Sotib olmang." },
        { title: "Kredit yopilgan", desc: "Avval nasiyada bo'lgan, to'liq to'langan. Boshqa xavflarni tekshiruv ro'yxati bilan tekshiring." },
        { title: "Bazada yo'q", desc: "Telefon IMEGO'da ro'yxatdan o'tmagan, u haqida ma'lumot yo'q. Bu xavfsiz degani emas: tekshiruv ro'yxatini bajaring." },
      ],
      howHeading: "Qanday ishlaydi",
      rolesHeading: "Kim nima qiladi?",
      buyerRole: { title: "Xaridorlar va ko'cha do'konlari", desc: "Telefon olishdan oldin IMEI ni bepul tekshiradi. Ro'yxatdan o'tish shart emas, bazaga ma'lumot kiritib bo'lmaydi." },
      storeRole: { title: "Nasiya va kredit do'konlari", desc: "Nasiyaga sotilgan telefonni bazaga kiritadi, to'lov yopilganda \"kredit yopilgan\" qiladi va o'zi ham tekshiradi. Yozuvlar admin do'konni tasdiqlagandan keyin ko'rinadi.", cta: "Do'kon sifatida ro'yxatdan o'tish" },
      faqHeading: "Ko'p beriladigan savollar",
      faq: [
        { q: "IMEI nima va uni qanday topaman?", a: "IMEI — har bir telefonning 15 xonali noyob raqami. Qo'ng'iroqlar bo'limida *#06# tering yoki Sozlamalar → Telefon haqida bo'limini oching. Ikki SIM-kartali telefonda ikkita IMEI bo'ladi — ikkalasini ham tekshiring." },
        { q: "Telefon nasiyada ekanini qanday bilsam bo'ladi?", a: "IMEI raqamini shu sahifada kiriting. \"Nasiyada\" natijasi do'kon bu telefon bo'yicha to'lanmagan nasiya borligini bildirganini anglatadi: to'lov yopilmaguncha telefon masofadan bloklanishi mumkin." },
        { q: "Tekshiruv pullikmi? Ro'yxatdan o'tish kerakmi?", a: "Yo'q. Xaridorlar uchun tekshiruv bepul, 24/7 ishlaydi va ro'yxatdan o'tishni talab qilmaydi. Sizdan shaxsiy ma'lumot so'ralmaydi." },
        { q: "Ma'lumotlar qayerdan olinadi?", a: "Bazani faqat admin tasdiqlagan nasiya do'konlari va lombardlar to'ldiradi. Banklar va xususiy nasiya kompaniyalarining yopiq bazalariga to'g'ridan-to'g'ri ulanish yo'q." },
        { q: "Natija \"Toza\" chiqsa, telefon to'liq xavfsizmi?", a: "\"Toza\" — bazada salbiy qayd yo'q degani. Pul berishdan oldin baribir 5 bandli tekshiruv ro'yxatini bajaring: iCloud/Google hisobidan chiqilgani, MDM profili yo'qligi va IMEI quti bilan mosligini tekshiring." },
        { q: "Telefonim bo'yicha qayd noto'g'ri bo'lsa nima qilaman?", a: "Natija ostidagi \"Bu qaydga e'tiroz bildirish\" tugmasi orqali e'tiroz yuboring. Admin do'kon bilan tekshiradi va siz bilan bog'lanadi." },
        { q: "IMEGO va UzIMEI (uzimei.uz) farqi nima?", a: "UzIMEI davlat tizimi: telefon O'zbekistonda ro'yxatdan o'tganini va aloqa uzilmasligini ko'rsatadi. IMEGO esa nasiya do'konlari va egalari kiritgan yozuvlar bo'yicha telefon nasiyada, o'g'irlangan yoki yo'qolganini ko'rsatadi. Xariddan oldin ikkalasida ham tekshiring." },
      ],
    },
    checklistItems: [
      {
        id: "account",
        title: "iCloud / Google / Mi Account dan to'liq chiqilganini tekshiring",
        detail:
          "Sotuvchidan 'Find My iPhone' yoki Google/Mi hisobini o'chirib, telefonni to'liq 'Reset' (zavod holatiga qaytarish) qilishini so'rang.",
      },
      {
        id: "mdm",
        title: "MDM va nasiya blokirovkasi (Device Management / Knox) ni tekshiring",
        detail:
          "iPhone: Settings → General → VPN & Device Management bo'limida profil yo'qligini ko'ring. Samsung/Android: 'PayJoy', 'KG State' yoki do'kon nazorat ilovalari yo'qligini tekshiring.",
      },
      {
        id: "match",
        title: "*#06# IMEI raqamini quti va SIM-loto bilan solishtiring",
        detail:
          "Ekrandagi IMEI1/IMEI2 qutidagi shtrix-kod va SIM-loto raqami bilan 100% mos kelishi kerak.",
      },
      {
        id: "uzimei",
        title: "UzIMEI (uzimei.uz) tizimida ro'yxatdan o'tganini tekshiring",
        detail:
          "O'zbekiston mobil operatorlarida aloqa uzilmasligi uchun ikkala SIM slot ham UzIMEI da ro'yxatdan o'tgan bo'lishi shart.",
      },
      {
        id: "receipt",
        title: "Asl xarid cheki, kafolat taloni va sotuvchi hujjatini so'rang",
        detail:
          "Sotuvchining pasport/ID ma'lumotini ko'ring va agar telefon avval nasiyaga olingan bo'lsa, to'lov to'liq yopilgani haqida ma'lumotnoma talab qiling.",
      },
    ],
    partnerPage: {
      title: "Hamkor do'konlar kabineti",
      subtitle:
        "Tasdiqlangan telefon do'konlari va nasiya markazlari uchun IMEI larni kiritish, to'lov yopilganda o'chirish (PAID_OFF) va statistika bo'limi.",
      loginTab: "Kirish",
      registerTab: "Ro'yxatdan o'tish",
      demoCredentials: "Sinov uchun tayyor hamkor hisobi:",
      email: "Email",
      loginId: "Telefon raqami (yoki eski email)",
      password: "Parol",
      name: "Mas'ul shaxs F.I.Sh.",
      storeName: "Do'kon nomi",
      city: "Shahar",
      phone: "Telefon raqam",
      address: "Manzil",
      loginBtn: "Kabinetga kirish",
      registerBtn: "Hamkor sifatida ariza berish",
      logoutBtn: "Chiqish",
      verifiedBadge: "Tasdiqlangan hamkor",
      pendingBadge: "Admin tasdig'i kutilmoqda",
      statsTotal: "Jami kiritilgan IMEI",
      statsActive: "Faol nasiyada",
      statsPaidOff: "To'lovi yopilgan",
      statsChecks: "Xaridorlar tekshiruvi",
      addSingleTitle: "Bitta IMEI qo'shish",
      bulkTitle: "Ommaviy (Bulk) IMEI kiritish",
      bulkHint:
        "Har qatorga bitta telefon: IMEI, [IMEI 2], shartnoma raqami, izoh. IMEI 2 ixtiyoriy.",
      markPaidOff: "To'lov yopildi (PAID_OFF)",
      paidOffLabel: "To'liq yopilgan",
      recordsTitle: "Do'koningizdagi IMEI qaydlari",
      mdmHint: "NasiyaGuard'da eski loginingiz bormi? U bilan kirish",
      mdmCardTitle: "Nasiya savdo",
      mdmCardText: "Telefonni nasiyaga bering: to'lov jadvali, eslatma va kechiksa masofadan bloklash (NasiyaGuard). Shu hisob bilan, qayta parolsiz.",
      mdmCardBtn: "Nasiya panelini ochish",
      stockCardTitle: "Ombor va kassa",
      stockCardText: "Do'kondagi telefonlarni IMEI'sini skanerlab omborga bepul kiriting, keyin shu yerdan soting.",
      stockCardBtn: "Omborni ochish",
      walletCardTitle: "Hamyon: {balance} so'm",
      walletCardText: "Har bir yozuv hamyondan to'lanadi. Balans va tarixni ko'rish.",
      lostCardTitle: "Mijoz telefoni holati (SMS-kod)",
      lostCardText: "Mijoz raqamiga kod yuboring, kod bilan telefonini o'g'irlangan, yo'qolgan yoki topilgan deb belgilang.",
      taxId: "STIR (9 xona) yoki JShShIR (14 xona)",
      imei2Placeholder: "IMEI 2 (ikkinchi SIM, ixtiyoriy)",
      serialPlaceholder: "Seriya raqami (ixtiyoriy, tavsiya etiladi)",
      deleteRecord: "O'chirish",
      deleteConfirm: "Bu qaydni butunlay o'chirasizmi? Faqat xato kiritilgan bo'lsa o'chiring.",
      alertsTitle: "Tekshiruv ogohlantirishlari",
      alertsHint: "Nasiyadagi telefoningiz IMEI'sini kimdir tekshirsa, bu yerda ko'rinadi. Bu telefon sotilayotganini bildirishi mumkin.",
      alertsEmpty: "Hozircha faol nasiyadagi telefonlaringiz tekshirilmagan.",
      telegramConnect: "Telegram'ga ulash",
      telegramConnected: "Telegram ulangan: tekshiruvlar haqida xabar keladi",
      telegramUnavailable: "Telegram bot hozircha sozlanmagan.",
      imeiLabel: "IMEI",
      imeiPlaceholder: "15 xonali IMEI",
      statusLabel: "Holat",
      statusSold: "Sotdim",
      contractLabel: "Shartnoma №",
      noteLabel: "Izoh",
      notePlaceholder: "Masalan: 12 oylik nasiya",
      addBtn: "Qo'shish",
      bulkBtn: "Ommaviy yuklash",
      colModel: "Model",
      colContract: "Shartnoma",
      colStatus: "Holat",
      colChecks: "Tekshiruvlar",
      colAction: "Amal",
      addedActive: "IMEI bazaga qo'shildi va darhol faollashtirildi.",
      addedPending: "IMEI qo'shildi. Do'kon tasdiqlanguncha xaridorlarga ko'rinmaydi.",
      insufficientFunds: "Hamyonda mablag' yetarli emas. Profil → Hamyon bo'limidan to'ldiring.",
      duplicateRecord: "Bu IMEI do'koningizda allaqachon ochiq yozuv sifatida bor. Qayta qo'shilmadi, pul yechilmadi.",
      bulkResult: "Qo'shildi: {created} ta. Xato (Luhn): {errors} ta.",
      recordsEmpty: "Hali IMEI kiritilmagan. Nasiyaga bergan birinchi telefoningizni yuqoridagi formadan qo'shing.",
      actionFailed: "Amal bajarilmadi. Sahifani yangilab, qayta urinib ko'ring.",
    },
    b2b: {
      badge: "B2B Zero-PII Nasiya API",
      title: "Shaxsiy ma'lumotsiz (Zero-PII) IMEI Tekshiruv API",
      introBefore:
        "Nasiya platformalari, banklar va lombardlar mijozning ismi, telefoni yoki shartnoma raqamini ochiqlamasdan, faqat",
      introAfter:
        "xesh orqali qurilma faol kreditda ekanligini (TRUE / FALSE) almashishi mumkin. Bu bank siri va shaxsiy ma'lumotlar qonunchiligiga to'liq mos keladi.",
      features: [
        { title: "Mijoz ma'lumoti chiqmaydi", desc: "API javobida F.I.Sh., pasport, telefon raqam yoki qarz summasi bo'lmaydi." },
        { title: "SHA-256 hash protokoli", desc: "IMEI brauzer yoki hamkor serverida xeshlanadi, ochiq matn sifatida uzatilmaydi." },
        { title: "Defoltni kamaytiradi", desc: "Mijoz nasiyaga olgan telefonini bozorda sota olmasa, oylik to'lov intizomi oshadi." },
      ],
      sandboxTitle: "Jonli API sandbox (sinov)",
      presetInstallment: "Faol nasiya IMEI",
      presetBlocked: "Bloklangan / O'g'irlangan",
      presetClean: "Toza IMEI",
      imeiPlaceholder: "15 xonali IMEI",
      keyLabel: "API kalit (x-api-key)",
      keyPlaceholder: "Hamkor API kalitingiz",
      keyNote: "Sinov uchun sizga berilgan hamkor API kalitini kiriting. Kalit faqat shu so'rovda ishlatiladi va saqlanmaydi.",
      runBtn: "Hash & Test API",
      running: "So'ralmoqda...",
      curlTitle: "cURL integratsiya namunasi",
      copy: "Nusxa olish",
      copied: "Nusxalandi",
      requestFailed: "So'rov bajarilmadi. Internetni tekshirib, qayta urinib ko'ring.",
    },
    auth: {
      loginTitle: "Kabinetga kirish",
      loginSubtitle: "Nasiyaga bergan telefonlaringizni boshqaring.",
      registerTitle: "Do'konni ro'yxatdan o'tkazish",
      registerSubtitle: "Ariza 2 daqiqa oladi. Admin STIR'ni tekshirgach, qaydlaringiz xaridorlarga ko'rinadi.",
      panelTitle: "Nasiyadagi telefon boshqa qo'lga sotilmasin",
      panelText: "IMEI'ni bir marta kiriting: kimdir uni tekshirsa, darhol \"nasiyada\" degan javobni ko'radi.",
      sectionStore: "Do'kon ma'lumotlari",
      sectionAccount: "Kirish ma'lumotlari",
      showPassword: "Parolni ko'rsatish",
      hidePassword: "Parolni yashirish",
      passwordHint: "Kamida 6 ta belgi",
      taxIdHint: "Yuridik shaxs uchun STIR (9 xona), YaTT uchun JShShIR (14 xona)",
      submitting: "Yuborilmoqda...",
      noAccount: "Hisobingiz yo'qmi?",
      haveAccount: "Hisobingiz bormi?",
      reviewNote: "Ariza yuborilgach, admin do'koningizni tekshiradi. Ungacha kiritgan IMEI'laringiz saqlanadi, lekin xaridorlarga ko'rinmaydi.",
      errInvalid: "Email yoki parol noto'g'ri.",
      errEmailExists: "Bu email bilan hisob allaqachon bor. Kirish bo'limidan foydalaning.",
      errTooMany: "Juda ko'p urinish. Bir necha daqiqadan keyin qayta urinib ko'ring.",
      errNotPartner: "Bu hisobda nasiya do'koni profili yo'q.",
      errNotAdmin: "Bu hisobda admin huquqi yo'q.",
      adminApprovalWait: "Telegram botga tasdiqlash so'rovi yuborildi. «Ruxsat berish» tugmasini bosing (3 daqiqa).",
      adminApprovalDenied: "Kirish Telegramda rad etildi.",
      adminApprovalExpired: "Tasdiqlash vaqti tugadi. Qaytadan kiring.",
      errGeneric: "Xatolik yuz berdi. Internetni tekshirib, qayta urinib ko'ring.",
      errTaxId: "STIR 9 xonali yoki JShShIR 14 xonali bo'lishi kerak.",
      adminTitle: "Admin panel",
      adminSubtitle: "Do'konlarni tasdiqlash, e'tirozlar va moderatsiya.",
      adminBtn: "Admin panelga kirish",
      benefits: [
        "Bitta yoki ommaviy (CSV) IMEI kiritish",
        "Telefon tekshirilsa, kabinet va Telegram'ga ogohlantirish",
        "To'lov yopilganda bir tugma bilan \"To'langan\" holati",
      ],
    },
    adminPage: {
      title: "Admin moderatsiya paneli",
      subtitle:
        "Nasiya do'konlarini tasdiqlash, tasdiqlanmagan do'konlar kiritgan IMEI larni ko'rib chiqish va platforma statistikasi.",
      loginHint: "Admin sifatida kirish uchun hamkor/admin hisobidan foydalaning:",
      statsChecksToday: "Bugungi tekshiruvlar",
      statsFlagged: "Xavfli / Nasiya aniqlangan",
      statsPending: "Kutilayotgan arizalar",
      statsPartners: "Faol hamkor do'konlar",
      pendingReportsTitle: "Tasdiq kutayotgan IMEI xabarlari",
      partnersTitle: "Hamkor do'konlar ro'yxati",
      approve: "Tasdiqlash",
      reject: "Rad etish",
      verifyPartner: "Do'konni tasdiqlash",
      revokePartner: "Tasdiqni bekor qilish",
      noPending: "Hozircha tasdiq kutayotgan yangi arizalar yo'q.",
      disputesTitle: "Xaridor e'tirozlari",
      noDisputes: "Ochiq e'tirozlar yo'q.",
      resolveDispute: "Hal qilindi",
      rejectRecord: "Qaydni rad etish",
      rejectRecordConfirm: "{imei} bo'yicha do'kon qaydi rad etiladi va xaridorlarga boshqa ko'rsatilmaydi. Davom etasizmi?",
      taxIdLabel: "STIR",
      colStore: "Do'kon",
      colCityContact: "Shahar / Aloqa",
      colOwner: "Mas'ul",
      colRecords: "Qaydlar",
      proof: "Dalil",
      ownerReport: "Egasining xabari",
      noPartners: "Hali ro'yxatdan o'tgan do'kon yo'q.",
      statusVerified: "Tasdiqlangan",
      statusPending: "Kutilmoqda",
    },
    appUpdate: {
      title: "Yangi versiya chiqdi",
      text: "IMEGO ning {version} versiyasi tayyor. Yangi imkoniyatlar va tuzatishlar uchun ilovani yangilang.",
      forceText: "Ilovaning bu versiyasi eskirgan. Davom etish uchun {version} versiyasini o'rnating.",
      button: "Yangilash",
      later: "Keyinroq",
    },
    install: {
      title: "IMEGO ilovasini o'rnating",
      desc: "Telefoningiz bosh ekranidan bir bosishda skanerlash va tekshirish.",
      button: "O'rnatish",
      iosHint: "Safari pastidagi «Ulashish» tugmasini bosing, so'ng «Bosh ekranga qo'shish» ni tanlang.",
      dismiss: "Yopish",
      guideLink: "Qanday o'rnatiladi?",
      pageTitle: "Ilovani telefonga o'rnatish",
      pageIntro: "Android uchun ilova Google Play'da. iPhone'da saytni bosh ekranga qo'shasiz: ikonka paydo bo'ladi va ilova alohida oynada ochiladi.",
      playText: "Eng oson yo'l: rasmiy ilovani do'kondan bepul o'rnating.",
      playButton: "Google Play'da ochish",
      installedTitle: "Ilova o'rnatilgan",
      installedText: "Siz IMEGO ni ilova sifatida ochib turibsiz. Hech narsa qilish shart emas.",
      readyTitle: "Telefoningiz o'rnatishga tayyor",
      androidTitle: "Android: Chrome, Samsung Internet",
      androidSteps: ["imei.temdon.uz ni Chrome'da oching.", "Pastdagi «O'rnatish» tugmasini bosing yoki ⋮ menyusidan «Ilovani o'rnatish» ni tanlang.", "«O'rnatish» ni tasdiqlang: ikonka bosh ekranga chiqadi."],
      iosTitle: "iPhone va iPad (Safari)",
      iosSteps: ["imei.temdon.uz ni Safari'da oching.", "Pastdagi «Ulashish» tugmasini bosing (yuqoriga strelkali kvadrat).", "«Bosh ekranga qo'shish» ni tanlang va «Qo'shish» ni bosing."],
      inAppTitle: "Telegram yoki Instagram ichida ochgan bo'lsangiz",
      inAppText: "Ilova ichidagi brauzerdan o'rnatib bo'lmaydi. Menyudan («⋮» yoki «…») «Brauzerda ochish» ni tanlang yoki havolani nusxalab Chrome/Safari'ga qo'ying.",
      inAppDetected: "Siz sahifani ilova ichidagi brauzerda ochgansiz: bu yerdan o'rnatib bo'lmaydi. Havolani nusxalab Chrome yoki Safari'da oching.",
      copyLink: "Havolani nusxalash",
      copied: "Nusxalandi",
      updateTitle: "Yangilanishlar o'zi keladi",
      updateText: "Ilovani qayta yuklab olish shart emas: har safar ochganingizda eng so'nggi versiya ishlaydi.",
      yourDevice: "Sizning qurilmangiz",
    },
    footer: {
      privacy: "Maxfiylik siyosati",
      legal:
        "© 2026 IMEGO · \"TGROUP\" MChJ, STIR 312 963 267, Chust. Ushbu platforma nasiya do'konlari kiritgan ma'lumotlar asosida ishlaydi hamda rasmiy bank/davlat reyestri hisoblanmaydi.",
      uzimeiNote:
        "Rasmiy davlat ro'yxatidan o'tganlik holatini doimo uzimei.uz orqali ham tekshiring.",
    },
    myPhones: {
      navLink: "Mening telefonlarim",
      title: "Mening telefonlarim",
      subtitle: "Telefonlaringizni saqlang va himoya qiling",
      stats: { total: "Barchasi", saved: "Saqlangan", reported: "Xabar berilgan" },
      intro: "Telefoningiz hali qo'lingizda ekan, IMEI raqamlarini saqlab qo'ying. O'g'irlansa yoki yo'qolsa, bitta tugma bilan xabar berasiz — IMEI'ni eslab qolish shart emas.",
      authTitle: "Kirish yoki ro'yxatdan o'tish",
      authIntro: "Telefon raqamingiz va parol bilan. Raqamingiz faqat admin ko'radi, xaridorlarga ko'rinmaydi.",
      tabLogin: "Kirish",
      tabRegister: "Ro'yxatdan o'tish",
      phoneLabel: "Telefon raqam",
      phoneHint: "Masalan: +998 90 123 45 67",
      nameLabel: "Ismingiz",
      passwordLabel: "Parol",
      loginBtn: "Kirish",
      registerBtn: "Ro'yxatdan o'tish",
      loading: "Yuborilmoqda...",
      sendCode: "SMS kod olish",
      codeLabel: "SMS kod",
      codeSent: "4 xonali kod {phone} raqamiga yuborildi. 5 daqiqa amal qiladi.",
      resendCode: "Kodni qayta yuborish",
      forgotLink: "Parolni unutdingizmi?",
      resetTitle: "Parolni tiklash",
      resetIntro: "Raqamingizga SMS kod yuboramiz, so'ng yangi parol o'rnatasiz.",
      newPasswordLabel: "Yangi parol",
      resetBtn: "Parolni yangilash",
      backToLogin: "Kirishga qaytish",
      loginIdLabel: "Telefon raqami yoki email",
      loginIdHint: "Akkauntga qo'shilgan email bilan ham kirish mumkin.",
      emailLabel: "Email (ixtiyoriy)",
      emailHint: "Qo'shsangiz, telefon raqami o'rniga email bilan ham kirasiz.",
      accountTitle: "Akkaunt",
      accountPhone: "Telefon",
      accountEmail: "Kirish uchun email",
      emailNone: "Qo'shilmagan",
      emailAdd: "Email qo'shish",
      emailChange: "O'zgartirish",
      emailRemove: "Olib tashlash",
      emailSave: "Saqlash",
      emailSaved: "Email saqlandi. Endi u bilan ham kirishingiz mumkin.",
      emailRemoved: "Email olib tashlandi.",
      installTitle: "Ilovani telefonga o'rnating",
      installText: "Bosh ekrandan bir bosishda oching. Play Market kerak emas.",
      accDeleteTitle: "Akkauntni o'chirish",
      accDeleteText: "Akkaunt, saqlangan telefonlar va kirish ma'lumotlari butunlay o'chiriladi. Buni ortga qaytarib bo'lmaydi. E'lon qilingan o'g'irlik xabarlari xaridorlarni ogohlantirish uchun muallifsiz saqlanib qoladi. Hisobdagi qoldiq mablag' ham o'chadi.",
      accDeleteStart: "Akkauntni o'chirish",
      accDeletePasswordLabel: "Tasdiqlash uchun parolingiz",
      accDeleteConfirm: "Butunlay o'chirish",
      accDeleted: "Akkauntingiz o'chirildi.",
      logout: "Chiqish",
      addTitle: "Telefon qo'shish",
      addOtherTitle: "Boshqa shaxs telefonini ro'yxatdan o'tkazish",
      addOtherIntro: "Oila a'zosi yoki xodimingiz telefonini saqlang: yo'qolsa, siz xabar bera olasiz, topgan odam esa sizga bog'lanadi. Saqlangach, telefonning IMEI'si va egasining raqami sizga ko'rsatilmaydi.",
      holderNameLabel: "Telefon egasining ismi",
      holderPhoneLabel: "Telefon egasining raqami",
      backupPhoneLabel: "Ikkinchi SIM raqami",
      backupMissing: "Ikkinchi SIM raqami kiritilmagan. Usiz telefon yo'qolsa, uni SMS-kod bilan belgilay olmaysiz: kiriting.",
      backupPhoneHint: "Telefon yo'qolsa, SMS-kod shu raqamga keladi: u bilan telefonni yo'qolgan deb belgilaysiz. Telefon ichidagi SIM o'g'rida qolishi mumkin, shuning uchun boshqa raqam kiriting.",
      backupTag: "2-SIM: {phone}",
      backupAdd: "2-SIM raqamini qo'shish",
      backupEdit: "O'zgartirish",
      contracts: {"title": "Mening shartnomalarim", "buyer": "Siz xaridorsiz", "guarantor": "Siz kafilsiz", "text": "Shartnoma matni", "agree": "Shartnomani o'qib chiqdim va shartlariga roziman", "getCode": "SMS kod olish", "code": "SMS kod", "sign": "Imzolash", "resend": "Kodni qayta yuborish", "signed": "Imzolandi", "changed": "Do'kon shartnomani o'zgartirdi. Yangi matnni o'qib, qayta imzolang."},
      installments: {"title":"Mening nasiyalarim","soldAt":"Olingan sana","price":"Umumiy narx","downPayment":"Boshlang'ich to'lov","store":"Do'kon","remaining":"Qolgan qarz","next":"Keyingi to'lov","overdue":"Muddati o'tgan","payWith":"To'lash","schedule":"To'lov jadvali","paid":"To'langan","paidOff":"To'liq to'langan","locked":"Telefon bloklangan. To'lovdan keyin o'zi ochiladi.","noOnline":"Do'kon onlayn to'lovni hali ulamagan. To'lov uchun do'konga murojaat qiling:","paidBack":"To'lov qabul qilinsa, qarz bir necha daqiqada yangilanadi."},
      details: "Batafsil",
      backupSave: "Saqlash",
      backupCancel: "Bekor qilish",
      backupSaved: "2-SIM raqami saqlandi.",
      priceNote: "Telefon qo'shish: {price} so'm · Balans: {balance} so'm.",
      topupLink: "Hamyonni to'ldirish",
      holderTag: "Egasi: {name}",
      imeiLabel: "IMEI 1",
      imeiHint: "*#06# terib bilib olasiz yoki qutidagi shtrix-kodni skanerlang.",
      imei2Label: "IMEI 2 (ikki SIM bo'lsa)",
      serialLabel: "Seriya raqami (ixtiyoriy)",
      labelLabel: "Nomi (ixtiyoriy)",
      labelPlaceholder: "Masalan: Onamning telefoni",
      addBtn: "Saqlash",
      scanToFill: "Qutidan skanerlash",
      empty: "Hali telefon qo'shilmagan.",
      statusProtected: "Saqlangan",
      statusPending: "Xabar admin tekshiruvida",
      statusPublished: "Bazada e'lon qilingan",
      statusRejected: "Xabar rad etildi",
      reportedAs: "Holat",
      reportBtn: "O'g'irlandi / Yo'qoldi",
      reportTitle: "Xabar berish",
      stolen: "O'g'irlangan",
      lost: "Yo'qolgan",
      descLabel: "Nima bo'ldi?",
      descPlaceholder: "Qachon va qayerda o'g'irlangani yoki yo'qolgani (kamida 20 belgi)",
      caseLabel: "Militsiya ish raqami (ixtiyoriy)",
      consent: "Ma'lumotlar to'g'ri ekanini tasdiqlayman. Yolg'on xabar uchun javobgarlikni bilaman.",
      sendReport: "Xabarni yuborish",
      cancel: "Bekor qilish",
      reportSent: "Xabar yuborildi. Admin tasdiqlagach, IMEI tekshiruvida \"o'g'irlangan\" deb ko'rinadi.",
      foundBtn: "Topildi",
      foundConfirm: "Telefon topildimi? Xabar bazadan olib tashlanadi.",
      foundDone: "Xabar olib tashlandi.",
      deleteBtn: "O'chirish",
      deleteConfirm: "Bu telefonni ro'yxatdan o'chirasizmi?",
      deletePrice: "O'chirish narxi: {price} so'm, hamyondan yechiladi.",
      checkBtn: "Tekshirish",
      passportBtn: "Raqamli pasport",
      passportTitle: "Raqamli pasport",
      passportHint: "Xaridor QR kodni skanerlab, telefon holatini darhol tekshiradi.",
      added: "Telefon saqlandi.",
      deleted: "Telefon o'chirildi.",
      transfer: {
        ownedTitle: "Bu telefon boshqa egada ro'yxatda",
        ownedText: "Telefonni sotib olgan bo'lsangiz, uni o'z nomingizga o'tkazing: eski egasiga SMS-kod boradi, u kodni sizga aytadi.",
        sendBtn: "Eski egaga kod yuborish",
        sentTo: "Kod {masked} raqamiga yuborildi. Uni eski egasidan so'rang.",
        codeLabel: "Eski egadan olingan kod",
        confirmBtn: "Nomimga o'tkazish",
        priceNote: "O'tkazish narxi: {price} so'm, hamyondan yechiladi.",
        done: "Telefon sizning nomingizga o'tkazildi.",
        reportOpen: "Bu telefon o'g'irlangan yoki yo'qolgan deb e'lon qilingan. Uni o'tkazib bo'lmaydi.",
        previousOwners: "Oldingi egalar",
        storeLink: "Sotib olingan telefonlar",
        storeLinkText: "Odamdan sotib olgan telefonlaringizni do'kon nomiga o'tkazing va keyingi xaridorga xuddi shunday o'tkazing.",
      },
      handover: {
        title: "Xaridorga rasmiylashtirish",
        steps: ["Ma'lumot", "SMS-kod", "Tayyor"],
        text: "Telefonni sotganda uni xaridor nomiga o'tkazing: IMEI, xaridorning raqami va ism-familiyasini kiriting. Xaridorga SMS-kod boradi, u kodni sizga aytadi. Telefon xaridorning IMEGO akkauntida ko'rinadi, sizda esa faqat yashirilgan ism va raqam qoladi.",
        imeiLabel: "Telefon IMEI raqami",
        phoneLabel: "Xaridorning telefon raqami",
        nameLabel: "Xaridorning ism-familiyasi",
        sendBtn: "Xaridorga kod yuborish",
        sentTo: "Kod {masked} raqamiga yuborildi. Uni xaridordan so'rang.",
        codeLabel: "Xaridordan olingan kod",
        confirmBtn: "Rasmiylashtirish",
        priceNote: "Narxi: {price} so'm, hamyoningizdan yechiladi.",
        done: "Rasmiylashtirildi: {name} · {phone}",
        newAccountHint: "Xaridor IMEGO'ga shu raqam bilan kiradi: kirish oynasida «Parolni unutdingizmi?» → SMS-kod → yangi parol.",
        historyTitle: "Rasmiylashtirilganlar",
        historyEmpty: "Hozircha yo'q.",
        statusLabel: "Holati",
        cash: "Naqd pulga",
        installment: "Muddatli to'lovga",
        installmentText: "Faqat IMEI kiriting, xaridor raqami shart emas. Boshqa do'kon IMEI'ni tekshirsa, telefon muddatli to'lovga olingani hamda do'koningiz nomi va raqami chiqadi. Qarz yopilgach, ro'yxatda «To'lov yopildi» tugmasini bosing.",
        installmentBtn: "Muddatli to'lovga belgilash",
        mdmText: "To'lov jadvali, eslatma va to'lov kechiksa telefonni masofadan bloklash. Xaridor qarzini IMEGO'da ko'radi.",
        mdmBtn: "Nasiya savdo ochish (bloklash bilan)",
        labelOnlyText: "Yoki bloklashsiz, faqat IMEI'ga «nasiyada» belgisini qo'ying:",
        installmentDone: "Telefon muddatli to'lovga belgilandi.",
        installmentList: "Muddatli telefonlar ro'yxati",
      },
      errors: {
        INVALID_PHONE: "Telefon raqamni +998 bilan to'liq kiriting.",
        INVALID_NAME: "Ismingizni kiriting.",
        INVALID_PASSWORD: "Parol kamida 6 belgi bo'lsin.",
        PHONE_EXISTS: "Bu raqam bilan akkaunt bor. Kirish bo'limidan kiring.",
        INVALID_EMAIL: "Email noto'g'ri. Masalan: ism@gmail.com",
        EMAIL_EXISTS: "Bu email boshqa akkauntda ishlatilgan.",
        INVALID_CODE: "SMS kod noto'g'ri yoki muddati o'tgan. Yangi kod oling.",
        CODE_COOLDOWN: "Kod hozirgina yuborildi. 1 daqiqadan so'ng qayta so'rang.",
        CODE_LIMIT: "Bu raqamga juda ko'p kod yuborildi. 1 soatdan so'ng urinib ko'ring.",
        SMS_FAILED: "SMS yuborib bo'lmadi. Birozdan so'ng qayta urinib ko'ring.",
        INVALID_LOGIN: "Telefon raqam yoki parol noto'g'ri.",
        WRONG_PASSWORD: "Parol noto'g'ri.",
        RATE_LIMITED: "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.",
        INVALID_IMEI: "IMEI 1 noto'g'ri (15 raqam, nazorat raqami mos emas).",
        INVALID_IMEI2: "IMEI 2 noto'g'ri yoki IMEI 1 bilan bir xil.",
        INVALID_SERIAL: "Seriya raqami noto'g'ri (lotin harflari va raqamlar).",
        INVALID_HOLDER_NAME: "Telefon egasining ismini kiriting.",
        INVALID_HOLDER_PHONE: "Telefon egasining raqamini to'liq kiriting.",
        INVALID_BACKUP_PHONE: "Ikkinchi SIM raqamini +998 bilan to'liq kiriting.",
        SAME_BACKUP_PHONE: "Ikkinchi SIM asosiy raqamdan boshqa bo'lsin: telefon o'g'irlansa, asosiy SIM unda qoladi.",
        INSUFFICIENT_FUNDS: "Hamyonda mablag' yetarli emas. Profil → Hamyon bo'limidan to'ldiring.",
        DUPLICATE: "Bu telefon allaqachon ro'yxatda.",
        OWNED_BY_OTHER: "Bu telefon boshqa IMEGO foydalanuvchisida ro'yxatda.",
        NOT_OWNED: "Bu telefon hech kimda ro'yxatda emas. Uni oddiy qo'shishingiz mumkin.",
        ALREADY_YOURS: "Bu telefon allaqachon sizning ro'yxatingizda.",
        OWNER_UNREACHABLE: "Eski egasining raqami topilmadi. Qo'llab-quvvatlash xizmatiga yozing.",
        ALREADY_THEIRS: "Bu telefon allaqachon shu xaridorning ro'yxatida.",
        SELF: "O'zingizning raqamingizga rasmiylashtirib bo'lmaydi.",
        LIMIT: "Ko'pi bilan 10 ta telefon saqlash mumkin.",
        INVALID_DESCRIPTION: "Tavsif 20 dan 1000 belgigacha bo'lsin.",
        CONSENT_REQUIRED: "Tasdiqlash belgisini qo'ying.",
        ALREADY_REPORTED: "Bu telefon bo'yicha xabar allaqachon yuborilgan.",
        REPORT_OPEN: "Avval \"Topildi\" ni bosing: ochiq xabari bor telefonni o'chirib bo'lmaydi.",
        GENERIC: "Xatolik. Internetni tekshirib, qayta urinib ko'ring.",
      },
    },
    report: {
      navLink: "O'g'irlangan telefon",
      homeCta: "Telefoningiz o'g'irlandimi yoki yo'qoldimi? Xabar bering",
      title: "O'g'irlangan yoki yo'qolgan telefon haqida xabar bering",
      intro: "Xabaringiz admin tekshirgandan keyin bazaga qo'shiladi. Shundan so'ng kimdir bu telefonni IMEI bo'yicha tekshirsa, \"Xavfli\" natijasini ko'radi va uni sotib olmaydi.",
      steps: [
        "Telefon IMEI raqamini kiriting: u qutida, chekda yoki operator shartnomasida yozilgan.",
        "Admin xabarni tekshiradi va kerak bo'lsa siz bilan bog'lanadi.",
        "Tasdiqlangach telefon bazada \"Xavfli\" deb ko'rinadi.",
      ],
      statusLabel: "Nima bo'ldi?",
      stolen: "O'g'irlandi",
      lost: "Yo'qoldi",
      imeiLabel: "Telefonning IMEI raqami",
      imeiHint: "15 ta raqam. Qutida, xarid chekida yoki *#06# orqali oldindan yozib olgan bo'lsangiz.",
      phoneLabel: "Siz bilan bog'lanish uchun telefon",
      phoneHint: "Raqamingizni faqat admin ko'radi, xaridorlarga ko'rsatilmaydi.",
      descLabel: "Qachon va qayerda bo'ldi?",
      descPlaceholder: "Masalan: 2026-yil 28-noyabr, Toshkent, Chorsu bozori yonida avtobusda o'g'irlandi.",
      caseLabel: "IIB ariza raqami (ixtiyoriy)",
      caseHint: "Ichki ishlar organlariga ariza bergan bo'lsangiz, raqamini yozing — tasdiqlash tezlashadi.",
      consent: "Telefon menga tegishli va ma'lumotlar to'g'ri ekanini tasdiqlayman. Yolg'on xabar boshqa odamga zarar yetkazadi va rad etiladi.",
      submit: "Xabarni yuborish",
      sentTitle: "Xabaringiz qabul qilindi",
      sentText: "Admin uni tekshiradi. Tasdiqlangach, bu IMEI ni tekshirgan har bir xaridor ogohlantirish ko'radi.",
      another: "Yana bir telefon haqida xabar berish",
      noImeiToggle: "IMEI'ni bilmayman",
      withImeiToggle: "IMEI'ni bilaman",
      noImeiHint: "IMEI'siz ham bo'ladi. Raqamlaringizga bog'langan, IMEGO'da saqlangan telefonni qidiramiz: SMS-kod bilan tasdiqlasangiz, u avtomatik belgilanadi. Topilmasa, ariza adminga boradi: u IMEI'ni topib bazaga qo'shadi.",
      modelLabel: "Telefon modeli",
      modelPlaceholder: "Masalan: Samsung Galaxy A55, qora",
      ownerNameLabel: "Ism-familiyangiz",
      extraPhoneLabel: "Qo'shimcha telefon raqami",
      extraPhoneHint: "Telefon topilsa, shu raqamga ham bog'lanamiz. Ikkinchi SIM yoki yaqiningiz raqami.",
      codeSentTo: "{masked} raqamiga SMS-kod yuborildi: bu raqamga bog'langan telefoningiz IMEGO'da saqlangan.",
      codeLabel: "SMS-kod",
      confirmBtn: "Tasdiqlash",
      noSmsBtn: "SMS kelmadi",
      autoTitle: "Telefoningiz belgilandi",
      autoText: "Raqamingizga bog'langan telefon belgilandi: {names}. Admin tasdiqlagach, uni tekshirgan xaridorlar ogohlantirish ko'radi.",
      ticketText: "Raqamlaringizga bog'langan telefon topilmadi. Ariza adminga yuborildi: u IMEI'ni topib bazaga qo'shadi va siz bilan bog'lanadi.",
      errors: {
        INVALID_IMEI: "IMEI noto'g'ri: 15 ta raqamni tekshiring.",
        INVALID_STATUS: "O'g'irlandi yoki yo'qoldi — birini tanlang.",
        INVALID_PHONE: "Telefon raqamini to'liq kiriting.",
        INVALID_DESCRIPTION: "Nima bo'lganini kamida 20 belgi bilan yozing.",
        CONSENT_REQUIRED: "Ma'lumotlar to'g'riligini tasdiqlang.",
        INVALID_EXTRA_PHONE: "Qo'shimcha raqamni to'liq kiriting yoki bo'sh qoldiring.",
        INVALID_MODEL: "Telefon modelini yozing.",
        INVALID_NAME: "Ism-familiyangizni yozing.",
        INVALID_CODE: "SMS-kod noto'g'ri yoki muddati o'tgan.",
        CODE_COOLDOWN: "Kod hozirgina yuborildi. 1 daqiqadan so'ng qayta urining.",
        CODE_LIMIT: "Bu raqamga juda ko'p kod yuborildi. 1 soatdan so'ng urinib ko'ring.",
        SMS_FAILED: "SMS yuborib bo'lmadi. Birozdan so'ng qayta urinib ko'ring.",
        RATE_LIMITED: "Juda ko'p urinish. Bir soatdan keyin qayta yuboring.",
        GENERIC: "Yuborib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.",
      },
    },
  },
  ru: {
    app: APP_STRINGS.ru,
    brandName: "IMEGO",
    brandTagline: "Платформа проверки рассрочки, кредитов и рисков блокировки",
    nav: {
      home: "Проверить IMEI",
      partner: "Партнёрские магазины",
      mainLabel: "Главное меню",
      offline: "Нет интернета. Показаны последние сохранённые данные.",
      footerLabel: "Нижнее меню",
      themeToggle: "Светлая / тёмная тема",
      menuToggle: "Открыть / закрыть меню",
      settings: "Настройки",
      login: "Войти",
      account: "Кабинет",
    },
    roles: {
      pageTitle: "Кто вы?",
      pageSubtitle: "Выберите раздел. У каждого раздела свой вход и регистрация.",
      loginBtn: "Войти",
      registerBtn: "Регистрация",
      cards: [
        {
          id: "user",
          title: "Пользователь",
          who: "Владелец телефона или покупатель",
          points: [
            "Регистрируете свои телефоны",
            "Если телефон потерян или украден, сразу отмечаете это",
            "Легко доказать, что телефон ваш",
          ],
          signInWith: "По номеру телефона и SMS-коду",
        },
        {
          id: "partner",
          title: "Магазин",
          who: "Магазин, продающий телефоны и в рассрочку",
          points: [
            "Вносит IMEI проданных телефонов и отмечает закрытие кредита",
            "Рассрочка: при просрочке блокирует телефон удалённо (NasiyaGuard)",
            "Всё в одном аккаунте; открывается после подтверждения админом",
          ],
          signInWith: "По email и паролю",
        },
      ],
      differenceTitle: "Один аккаунт магазина",
      difference:
        "Продажа телефонов и рассрочка — в одном аккаунте. В кабинете вы вносите телефоны в базу, а кнопка «Рассрочка» открывает панель NasiyaGuard без повторного пароля.",
      noAccountNeeded: "Для проверки IMEI регистрация не нужна.",
    },
    statusLabels: {
      CLEAN: "Чистый",
      INSTALLMENT: "В рассрочке",
      STOLEN: "Украден",
      LOST: "Утерян",
      MDM_LOCKED: "Заблокирован MDM",
      PAID_OFF: "Погашен",
    },
    hero: {
      badge: "База магазинов рассрочки",
      title: "Покупайте безопасно.",
      titleAccent: "Сначала проверьте IMEI!",
      subtitle:
        "Мгновенная проверка по базе магазинов рассрочки Узбекистана, подтверждённых администратором: активная рассрочка (насия), кража, потеря или MDM-блокировка.",
      placeholder: "15-значный IMEI",
      checkBtn: "Проверить",
      checkingBtn: "Проверка...",
      quickSamples: "Тестовые IMEI для проверки:",
      luhnValid: "Контрольная сумма Luhn верна (15 цифр)",
      luhnInvalid: "Неверная контрольная сумма IMEI (ошибка Luhn)",
      modeImei: "IMEI",
      modeSerial: "Серийный номер",
      serialPlaceholder: "Например: R58N12ABCDE",
      serialHint: "Серийный номер указан на коробке и в Настройки → О телефоне.",
      serialInvalid: "Серийный номер — от 5 до 20 латинских букв или цифр.",
      serialNotFound: "По этому серийному номеру записей о рассрочке нет. Магазины не всегда указывают серийный номер, поэтому проверьте и IMEI (*#06#).",
      luhnIncomplete: "Введите 15 цифр",
      scanBtn: "Сканировать камерой",
      scanTitle: "Сканирование штрих-кода",
      scanHint: "Поместите IMEI с коробки или экрана *#06# в рамку. Расстояние 15–20 см.",
      scanUnsupported: "Этот браузер не поддерживает сканирование. Введите IMEI вручную.",
      scanClose: "Закрыть",
      scanPhoto: "Считать с фото",
      scanTorch: "Фонарик",
      scanStarting: "Запуск камеры…",
      scanNoCode: "На фото не найден IMEI. Снимите ближе и при хорошем освещении, чтобы номер IMEI был чётко виден.",
      scanReadingPhoto: "Читаем фото…",
      scanCameraDenied: "Нет доступа к камере. Разрешите его в настройках браузера или считайте с фото.",
      appScanTitle: "Сканировать",
      appScanHint: "Штрихкод на коробке или на экране *#06#",
      appTypeLabel: "Или введите IMEI вручную",
      whereImei: "Где найти IMEI?",
      whereImeiHint: "Наберите *#06#, номер появится на экране",
      recentTitle: "Последние проверки",
      recentClear: "Очистить",
      disclaimerTitle: "Юридическое уведомление",
      disclaimerText:
        "Результаты отражают только записи, внесённые магазинами рассрочки и ломбардами, подтверждёнными администратором. Прямого публичного API к закрытым базам банков и сервисов рассрочки нет — перед покупкой проверьте телефон и сами.",
    },
    howToModal: {
      title: "Как найти IMEI на телефоне?",
      step1Title: "1. Самый быстрый способ: наберите *#06#",
      step1Desc:
        "Откройте звонилку и наберите *#06#. На экране сразу появятся IMEI 1 (и IMEI 2 для Dual-SIM).",
      step2Title: "2. Через настройки телефона",
      step2Desc:
        "iPhone: Настройки → Основные → Об этом устройстве. Android: Настройки → О телефоне → Статус / IMEI.",
      step3Title: "3. Сверьте с коробкой и лотком SIM",
      step3Desc:
        "Убедитесь, что IMEI на экране на 100% совпадает с наклейкой на коробке и гравировкой на SIM-лотке.",
      close: "Понятно",
    },
    result: {
      cleanBadge: "В БАЗЕ НЕГАТИВНЫХ ЗАПИСЕЙ НЕ НАЙДЕНО",
      cleanTitle: "Негативных записей нет",
      cleanDesc: "По этому IMEI нет записей о долге по рассрочке, краже или блокировке.",
      installmentBadge: "ЕСТЬ ЗАПИСЬ О РАССРОЧКЕ / КРЕДИТЕ",
      installmentTitle: "Есть активная рассрочка",
      installmentDesc: "Партнёрский магазин сообщил о непогашенной рассрочке за этот телефон.",
      dangerBadge: "ОПАСНО: КРАЖА / ПОТЕРЯ",
      dangerTitle: "Украден или утерян",
      dangerDesc: "Об этом телефоне заявили как об украденном или утерянном.",
      paidOffBadge: "КРЕДИТ ЗАКРЫТ",
      paidOffTitle: "Рассрочка полностью закрыта",
      paidOffDesc: "Телефон был в рассрочке, магазин подтвердил полное погашение.",
      overdueBadge: "ПРОСРОЧКА ПО КРЕДИТУ",
      overdueTitle: "Платёж по рассрочке просрочен",
      overdueDesc: "Магазин сообщил о просрочке и удалённо заблокировал телефон.",
      adviceTitle: "Что делать",
      cleanAdvice: "Магазины вносят не все телефоны. Попросите у продавца коробку и документы и осмотрите телефон сами.",
      installmentAdvice: "Не покупайте, пока рассрочка не закрыта: магазин может заблокировать телефон удалённо.",
      dangerAdvice: "Не покупайте этот телефон: можно потерять и деньги, и сам телефон.",
      paidOffAdvice: "Попросите у продавца документы на телефон и осмотрите его сами.",
      overdueAdvice: "Не покупайте, пока долг не погашен. Сначала свяжитесь с магазином.",
      copyImei: "Скопировать IMEI",
      copiedImei: "IMEI скопирован",
      deviceSpecs: "Устройство",
      modelUnknown: "Этой модели пока нет в нашей базе устройств. На проверку рассрочки и кражи это не влияет.",
      tac: "TAC-код",
      recordDetails: "Детали записи в базе",
      source: "Источник",
      storeName: "Магазин / Источник",
      reportedDate: "Дата добавления",
      contractNumber: "№ договора / заявки",
      notes: "Комментарий",
      contact: "Контакт",
      checklistTitle: "Чек-лист покупателя против мошенничества",
      checkAnother: "Проверить другой IMEI",
      sourceMdm: "Подтверждено MDM-системой магазина",
      sourcePartner: "Внесено магазином-партнёром",
      sourceCommunity: "Сообщение пользователя (одобрено админом)",
      callStore: "Позвонить в магазин",
      paidOffHistory: "По этому устройству {count} прежних рассрочек полностью оплачены и закрыты.",
      soldByStore: "Этот телефон продан магазином «{store}» {date} (законная продажа).",
      notFoundBadge: "НЕ НАЙДЕН В БАЗЕ IMEGO",
      notFoundTitle: "Этого IMEI нет в базе IMEGO",
      notFoundDesc:
        "Этот телефон не регистрировал в IMEGO ни магазин, ни владелец, поэтому данных о нём нет.",
      notFoundWarningTitle: "Это не значит, что он безопасен",
      notFoundWarning: "Перед покупкой попросите у продавца коробку и документы.",
      ownerRegistered: "Владелец зарегистрировал этот телефон в IMEGO.",
      summaryCredit: "Рассрочка",
      summaryTheft: "Кража / потеря",
      summaryRecords: "Записей на платформе",
      summaryNone: "Нет записей",
      summaryActive: "Активная",
      summaryOverdue: "Просрочена",
      summaryClosed: "Закрыта",
      summaryReported: "Есть заявление",
      summaryTimes: "{count}",
      dualSimHint: "На телефоне с двумя SIM проверьте оба IMEI.",
      imeiNumber: "Номер IMEI",
      checkedAt: "Время проверки",
      checkedOk: "Данные успешно проверены",
      photoCredit: "Фото",
      share: "Поделиться результатом",
      copied: "Ссылка скопирована",
      shareText: "Результат проверки IMEI",
      serverError: "Ошибка проверки. Проверьте интернет и попробуйте снова.",
      imeiLabel: "IMEI-номер телефона",
      disputeOpen: "Оспорить эту запись",
      disputeTitle: "Оспорить запись",
      disputeDesc: "Если рассрочка погашена или IMEI указан неверно, напишите нам. Админ проверит с магазином и свяжется с вами.",
      disputePhone: "Ваш номер телефона",
      disputeMessage: "Что не так? (например: рассрочка полностью погашена в марте 2025)",
      disputeSubmit: "Отправить",
      disputeSent: "Обращение принято. Админ скоро свяжется с вами.",
      disputeError: "Не удалось отправить. Проверьте номер и комментарий (не менее 10 символов).",
    },
    howItWorks: [
      {
        title: "Магазины вносят сразу",
        desc: "Магазин, продавший телефон в рассрочку, регистрирует его в MDM-панели — и он сразу отображается здесь как «в рассрочке». После полной оплаты статус автоматически становится «кредит закрыт».",
      },
      {
        title: "IMEI проверяется математически",
        desc: "15-значный IMEI проверяется алгоритмом Луна, а по первым 8 цифрам (TAC) определяется модель телефона.",
      },
      {
        title: "Проверка на стороне покупателя",
        desc: "Даже если записей нет, перед оплатой лично проверьте телефон: выполнен выход из iCloud/Google, нет MDM-профиля, IMEI совпадает с коробкой.",
      },
    ],
    home: {
      trustChips: ["Проверка Luhn + TAC", "MDM в реальном времени", "Без данных покупателя", "Бесплатно, 24/7"],
      featuresHeading: "Почему стоит проверить IMEI?",
      features: [
        { title: "Реестр магазинов-партнёров", desc: "Магазины вносят IMEI телефонов, проданных в рассрочку, и отмечают «кредит закрыт» после оплаты." },
        { title: "NasiyaGuard MDM", desc: "Интеграция с MDM-системой магазина: телефон в рассрочке определяется сразу." },
        { title: "Только проверенные магазины", desc: "Базу заполняют только магазины рассрочки, проверенные админом. Обычные пользователи только проверяют." },
        { title: "Чек-лист покупателя", desc: "5 пунктов, которые нужно лично проверить на телефоне перед оплатой." },
      ],
      verdictHeading: "Что означает результат?",
      verdicts: [
        { title: "Чистый", desc: "Нет активной рассрочки, блокировки или записи о краже. Всё равно пройдите чек-лист." },
        { title: "В рассрочке", desc: "По телефону есть неоплаченная рассрочка. Не покупайте до закрытия — магазин может его заблокировать." },
        { title: "Просрочка", desc: "Платёж по рассрочке просрочен, магазин заблокировал телефон. Не покупайте до погашения." },
        { title: "Опасно", desc: "Отмечен как украденный или утерянный. Не покупайте." },
        { title: "Кредит закрыт", desc: "Был в рассрочке, полностью оплачен. Другие риски проверьте по чек-листу." },
        { title: "Нет в базе", desc: "Телефон не зарегистрирован в IMEGO, данных о нём нет. Это не гарантия безопасности: пройдите чек-лист." },
      ],
      howHeading: "Как это работает",
      rolesHeading: "Кто что делает?",
      buyerRole: { title: "Покупатели и уличные магазины", desc: "Бесплатно проверяют IMEI перед покупкой. Регистрация не нужна, вносить данные в базу нельзя." },
      storeRole: { title: "Магазины рассрочки и кредита", desc: "Вносят телефоны, проданные в рассрочку, отмечают «кредит закрыт» после оплаты и сами тоже проверяют. Записи видны после подтверждения магазина админом.", cta: "Зарегистрировать магазин" },
      faqHeading: "Частые вопросы",
      faq: [
        { q: "Что такое IMEI и как его узнать?", a: "IMEI — уникальный 15-значный номер каждого телефона. Наберите *#06# в звонилке или откройте Настройки → О телефоне. У телефона с двумя SIM-картами два IMEI — проверьте оба." },
        { q: "Как узнать, что телефон в рассрочке?", a: "Введите IMEI на этой странице. Результат «В рассрочке» означает, что магазин сообщил о неоплаченной рассрочке по этому телефону: пока она не закрыта, телефон могут заблокировать удалённо." },
        { q: "Проверка платная? Нужна регистрация?", a: "Нет. Для покупателей проверка бесплатна, работает 24/7 и не требует регистрации. Личные данные не запрашиваются." },
        { q: "Откуда берутся данные?", a: "Базу пополняют только магазины рассрочки и ломбарды, подтверждённые администратором. Прямого доступа к закрытым базам банков и частных компаний рассрочки нет." },
        { q: "Если результат «Чистый», телефон полностью безопасен?", a: "«Чистый» значит, что в базе нет негативных записей. Перед оплатой всё равно пройдите чек-лист из 5 пунктов: выход из iCloud/Google, отсутствие MDM-профиля и совпадение IMEI с коробкой." },
        { q: "Что делать, если запись о моём телефоне ошибочна?", a: "Отправьте возражение кнопкой «Оспорить эту запись» под результатом. Администратор проверит с магазином и свяжется с вами." },
        { q: "Чем IMEGO отличается от UzIMEI (uzimei.uz)?", a: "UzIMEI: государственная система, она показывает, зарегистрирован ли телефон в Узбекистане и не отключат ли связь. IMEGO показывает по записям магазинов рассрочки и владельцев, числится ли телефон в рассрочке, украденным или потерянным. Перед покупкой проверьте в обеих." },
      ],
    },
    checklistItems: [
      {
        id: "account",
        title: "Убедитесь в полном выходе из iCloud / Google / Mi Account",
        detail:
          "Попросите продавца отключить 'Найти iPhone' или аккаунт Google/Mi и сделать полный сброс до заводских настроек при вас.",
      },
      {
        id: "mdm",
        title: "Проверьте MDM-профили и блокировки рассрочки (Device Management / Knox)",
        detail:
          "iPhone: Настройки → Основные → VPN и управление устройством. Samsung/Android: проверьте отсутствие PayJoy, KG Locked и корпоративных профилей.",
      },
      {
        id: "match",
        title: "Сверьте *#06# с коробкой и лотком SIM-карты",
        detail:
          "IMEI1 и IMEI2 на экране должны полностью совпадать с коробкой и SIM-лотком.",
      },
      {
        id: "uzimei",
        title: "Проверьте регистрацию в системе UzIMEI (uzimei.uz)",
        detail:
          "Оба слота IMEI должны быть официально зарегистрированы в Узбекистане, чтобы связь не отключилась через 30 дней.",
      },
      {
        id: "receipt",
        title: "Запросите оригинальный чек, гарантию и удостоверение продавца",
        detail:
          "Проверьте паспорт/ID продавца. Если телефон брался в рассрочку, требуйте справку о полном погашении долга.",
      },
    ],
    partnerPage: {
      title: "Кабинет партнёрского магазина",
      subtitle:
        "Вход для проверенных магазинов телефонов и точек рассрочки: добавление IMEI, закрытие долга (PAID_OFF) и аналитика проверок.",
      loginTab: "Вход",
      registerTab: "Регистрация",
      demoCredentials: "Демо-доступ партнёра:",
      email: "Email",
      loginId: "Номер телефона (или старый email)",
      password: "Пароль",
      name: "ФИО ответственного лица",
      storeName: "Название магазина",
      city: "Город",
      phone: "Телефон",
      address: "Адрес",
      loginBtn: "Войти в кабинет",
      registerBtn: "Подать заявку партнёра",
      logoutBtn: "Выйти",
      verifiedBadge: "Проверенный партнёр",
      pendingBadge: "Ожидает подтверждения админом",
      statsTotal: "Всего IMEI в базе",
      statsActive: "В активной рассрочке",
      statsPaidOff: "Погашено (PAID_OFF)",
      statsChecks: "Проверок покупателями",
      addSingleTitle: "Добавить один IMEI",
      bulkTitle: "Массовая загрузка IMEI",
      bulkHint:
        "Один телефон на строку: IMEI, [IMEI 2], номер договора, комментарий. IMEI 2 необязателен.",
      markPaidOff: "Долг закрыт (PAID_OFF)",
      paidOffLabel: "Погашен",
      recordsTitle: "Записи вашего магазина",
      mdmHint: "Есть старый логин NasiyaGuard? Войти с ним",
      mdmCardTitle: "Рассрочка",
      mdmCardText: "Продавайте в рассрочку: график платежей, напоминания и удалённая блокировка при просрочке (NasiyaGuard). Тот же аккаунт, без повторного пароля.",
      mdmCardBtn: "Открыть панель рассрочки",
      stockCardTitle: "Склад и касса",
      stockCardText: "Заносите телефоны магазина на склад бесплатно, сканируя IMEI, и продавайте их отсюда.",
      stockCardBtn: "Открыть склад",
      walletCardTitle: "Кошелёк: {balance} сум",
      walletCardText: "Каждая запись оплачивается из кошелька. Баланс и история.",
      lostCardTitle: "Статус телефона клиента (SMS-код)",
      lostCardText: "Отправьте код на номер клиента и с этим кодом отметьте телефон украденным, потерянным или найденным.",
      taxId: "ИНН (9 цифр) или ПИНФЛ (14 цифр)",
      imei2Placeholder: "IMEI 2 (вторая SIM, необязательно)",
      serialPlaceholder: "Серийный номер (необязательно, рекомендуется)",
      deleteRecord: "Удалить",
      deleteConfirm: "Удалить запись навсегда? Удаляйте, только если она внесена по ошибке.",
      alertsTitle: "Оповещения о проверках",
      alertsHint: "Если кто-то проверит IMEI вашего телефона в рассрочке, это появится здесь. Возможно, телефон пытаются продать.",
      alertsEmpty: "Ваши телефоны в активной рассрочке пока не проверялись.",
      telegramConnect: "Подключить Telegram",
      telegramConnected: "Telegram подключён: оповещения о проверках включены",
      telegramUnavailable: "Telegram-бот пока не настроен.",
      imeiLabel: "IMEI",
      imeiPlaceholder: "IMEI из 15 цифр",
      statusLabel: "Статус",
      statusSold: "Продал",
      contractLabel: "№ договора",
      noteLabel: "Комментарий",
      notePlaceholder: "Например: рассрочка на 12 месяцев",
      addBtn: "Добавить",
      bulkBtn: "Загрузить списком",
      colModel: "Модель",
      colContract: "Договор",
      colStatus: "Статус",
      colChecks: "Проверки",
      colAction: "Действие",
      addedActive: "IMEI добавлен в базу и сразу активирован.",
      addedPending: "IMEI добавлен. Покупатели увидят его после подтверждения магазина.",
      insufficientFunds: "Недостаточно средств в кошельке. Пополните его: Профиль → Кошелёк.",
      duplicateRecord: "Этот IMEI уже есть в открытых записях вашего магазина. Не добавлен, деньги не списаны.",
      bulkResult: "Добавлено: {created}. Ошибок (Luhn): {errors}.",
      recordsEmpty: "IMEI пока не добавлены. Внесите первый проданный в рассрочку телефон через форму выше.",
      actionFailed: "Не удалось выполнить действие. Обновите страницу и попробуйте снова.",
    },
    b2b: {
      badge: "B2B Zero-PII API рассрочки",
      title: "API проверки IMEI без персональных данных (Zero-PII)",
      introBefore:
        "Платформы рассрочки, банки и ломбарды могут обмениваться признаком активного кредита (TRUE / FALSE) только по хешу",
      introAfter:
        "— без раскрытия имени, телефона или номера договора клиента. Это полностью соответствует законодательству о банковской тайне и персональных данных.",
      features: [
        { title: "Данные клиента не раскрываются", desc: "В ответе API нет ФИО, паспорта, телефона или суммы долга." },
        { title: "Протокол SHA-256", desc: "IMEI хешируется в браузере или на сервере партнёра и не передаётся открытым текстом." },
        { title: "Снижает дефолты", desc: "Если телефон из рассрочки нельзя перепродать, платёжная дисциплина растёт." },
      ],
      sandboxTitle: "Живая песочница API",
      presetInstallment: "IMEI в рассрочке",
      presetBlocked: "Заблокирован / украден",
      presetClean: "Чистый IMEI",
      imeiPlaceholder: "IMEI из 15 цифр",
      keyLabel: "API-ключ (x-api-key)",
      keyPlaceholder: "Ваш партнёрский API-ключ",
      keyNote: "Введите выданный вам партнёрский API-ключ. Он используется только в этом запросе и не сохраняется.",
      runBtn: "Hash & Test API",
      running: "Запрос...",
      curlTitle: "Пример интеграции через cURL",
      copy: "Копировать",
      copied: "Скопировано",
      requestFailed: "Запрос не выполнен. Проверьте интернет и попробуйте снова.",
    },
    auth: {
      loginTitle: "Вход в кабинет",
      loginSubtitle: "Управляйте телефонами, проданными в рассрочку.",
      registerTitle: "Регистрация магазина",
      registerSubtitle: "Заявка займёт 2 минуты. После проверки ИНН админом ваши записи увидят покупатели.",
      panelTitle: "Телефон в рассрочке не должен уйти в чужие руки",
      panelText: "Внесите IMEI один раз: любой, кто его проверит, сразу увидит «в рассрочке».",
      sectionStore: "Данные магазина",
      sectionAccount: "Данные для входа",
      showPassword: "Показать пароль",
      hidePassword: "Скрыть пароль",
      passwordHint: "Не менее 6 символов",
      taxIdHint: "ИНН юрлица (9 цифр) или ПИНФЛ ИП (14 цифр)",
      submitting: "Отправка...",
      noAccount: "Нет аккаунта?",
      haveAccount: "Уже есть аккаунт?",
      reviewNote: "После отправки админ проверит магазин. До этого внесённые IMEI сохраняются, но покупателям не видны.",
      errInvalid: "Неверный email или пароль.",
      errEmailExists: "Аккаунт с этим email уже есть. Войдите в кабинет.",
      errTooMany: "Слишком много попыток. Попробуйте через несколько минут.",
      errNotPartner: "У этого аккаунта нет профиля магазина рассрочки.",
      errNotAdmin: "У этого аккаунта нет прав администратора.",
      adminApprovalWait: "Запрос на подтверждение отправлен в Telegram-бот. Нажмите «Ruxsat berish» (3 минуты).",
      adminApprovalDenied: "Вход отклонён в Telegram.",
      adminApprovalExpired: "Время подтверждения истекло. Войдите снова.",
      errGeneric: "Произошла ошибка. Проверьте интернет и попробуйте снова.",
      errTaxId: "ИНН — 9 цифр или ПИНФЛ — 14 цифр.",
      adminTitle: "Панель администратора",
      adminSubtitle: "Проверка магазинов, обращения и модерация.",
      adminBtn: "Войти в панель",
      benefits: [
        "Добавление IMEI по одному или списком (CSV)",
        "Оповещение в кабинете и Telegram, когда телефон проверяют",
        "Отметка «погашено» одной кнопкой",
      ],
    },
    adminPage: {
      title: "Панель модерации администратора",
      subtitle:
        "Подтверждение магазинов рассрочки, проверка записей неподтверждённых магазинов и статистика платформы.",
      loginHint: "Для входа в админ-панель используйте учётную запись администратора:",
      statsChecksToday: "Проверок сегодня",
      statsFlagged: "Выявлено рисков/насия",
      statsPending: "Ожидают модерации",
      statsPartners: "Активных партнёров",
      pendingReportsTitle: "Ожидающие модерации IMEI-отчёты",
      partnersTitle: "Список партнёрских магазинов",
      approve: "Одобрить",
      reject: "Отклонить",
      verifyPartner: "Верифицировать магазин",
      revokePartner: "Снять верификацию",
      noPending: "Новых заявок на модерацию пока нет.",
      disputesTitle: "Обращения покупателей",
      noDisputes: "Открытых обращений нет.",
      resolveDispute: "Решено",
      rejectRecord: "Отклонить запись",
      rejectRecordConfirm: "Запись магазина по {imei} будет отклонена и больше не будет показываться покупателям. Продолжить?",
      taxIdLabel: "ИНН",
      colStore: "Магазин",
      colCityContact: "Город / Контакт",
      colOwner: "Ответственный",
      colRecords: "Записи",
      proof: "Доказательство",
      ownerReport: "Сообщение владельца",
      noPartners: "Зарегистрированных магазинов пока нет.",
      statusVerified: "Подтверждён",
      statusPending: "Ожидает",
    },
    appUpdate: {
      title: "Вышла новая версия",
      text: "Версия IMEGO {version} готова. Обновите приложение, чтобы получить новые функции и исправления.",
      forceText: "Эта версия приложения устарела. Чтобы продолжить, установите версию {version}.",
      button: "Обновить",
      later: "Позже",
    },
    install: {
      title: "Установите приложение IMEGO",
      desc: "Сканирование и проверка в одно касание с главного экрана.",
      button: "Установить",
      iosHint: "Нажмите «Поделиться» внизу Safari и выберите «На экран Домой».",
      dismiss: "Закрыть",
      guideLink: "Как установить?",
      pageTitle: "Установка приложения на телефон",
      pageIntro: "Для Android приложение есть в Google Play. На iPhone добавьте сайт на экран «Домой»: появится иконка, и он будет открываться в отдельном окне.",
      playText: "Самый простой способ: бесплатно установите официальное приложение из магазина.",
      playButton: "Открыть в Google Play",
      installedTitle: "Приложение установлено",
      installedText: "Вы открыли IMEGO как приложение. Ничего делать не нужно.",
      readyTitle: "Телефон готов к установке",
      androidTitle: "Android: Chrome, Samsung Internet",
      androidSteps: ["Откройте imei.temdon.uz в Chrome.", "Нажмите кнопку «Установить» внизу или выберите «Установить приложение» в меню ⋮.", "Подтвердите «Установить»: иконка появится на главном экране."],
      iosTitle: "iPhone и iPad (Safari)",
      iosSteps: ["Откройте imei.temdon.uz в Safari.", "Нажмите «Поделиться» внизу (квадрат со стрелкой вверх).", "Выберите «На экран Домой» и нажмите «Добавить»."],
      inAppTitle: "Если открыли внутри Telegram или Instagram",
      inAppText: "Из встроенного браузера установить нельзя. В меню («⋮» или «…») выберите «Открыть в браузере» или скопируйте ссылку в Chrome/Safari.",
      inAppDetected: "Страница открыта во встроенном браузере приложения: отсюда установить нельзя. Скопируйте ссылку и откройте в Chrome или Safari.",
      copyLink: "Скопировать ссылку",
      copied: "Скопировано",
      updateTitle: "Обновления приходят сами",
      updateText: "Переустанавливать не нужно: при каждом открытии работает последняя версия.",
      yourDevice: "Ваше устройство",
    },
    footer: {
      privacy: "Политика конфиденциальности",
      legal:
        "© 2026 IMEGO · ООО «TGROUP», ИНН 312 963 267, Чуст. Платформа работает на основе данных магазинов рассрочки и не является официальным государственным или банковским реестром.",
      uzimeiNote:
        "Официальную регистрацию устройства в Узбекистане всегда дополнительно проверяйте на uzimei.uz.",
    },
    myPhones: {
      navLink: "Мои телефоны",
      title: "Мои телефоны",
      subtitle: "Сохраните и защитите свои телефоны",
      stats: { total: "Все", saved: "Сохранены", reported: "Заявлены" },
      intro: "Пока телефон у вас в руках, сохраните его IMEI. Если его украдут или он потеряется, сообщите одной кнопкой — помнить IMEI не нужно.",
      authTitle: "Вход или регистрация",
      authIntro: "По номеру телефона и паролю. Номер видит только администратор, покупателям он не показывается.",
      tabLogin: "Вход",
      tabRegister: "Регистрация",
      phoneLabel: "Номер телефона",
      phoneHint: "Например: +998 90 123 45 67",
      nameLabel: "Ваше имя",
      passwordLabel: "Пароль",
      loginBtn: "Войти",
      registerBtn: "Зарегистрироваться",
      loading: "Отправка...",
      sendCode: "Получить SMS-код",
      codeLabel: "SMS-код",
      codeSent: "4-значный код отправлен на {phone}. Действует 5 минут.",
      resendCode: "Отправить код ещё раз",
      forgotLink: "Забыли пароль?",
      resetTitle: "Восстановление пароля",
      resetIntro: "Отправим SMS-код на ваш номер, затем вы зададите новый пароль.",
      newPasswordLabel: "Новый пароль",
      resetBtn: "Обновить пароль",
      backToLogin: "Вернуться ко входу",
      loginIdLabel: "Номер телефона или email",
      loginIdHint: "Можно войти и по email, добавленному в аккаунт.",
      emailLabel: "Email (необязательно)",
      emailHint: "Если добавите, сможете входить по email вместо номера.",
      accountTitle: "Аккаунт",
      accountPhone: "Телефон",
      accountEmail: "Email для входа",
      emailNone: "Не добавлен",
      emailAdd: "Добавить email",
      emailChange: "Изменить",
      emailRemove: "Удалить",
      emailSave: "Сохранить",
      emailSaved: "Email сохранён. Теперь можно входить и по нему.",
      emailRemoved: "Email удалён.",
      installTitle: "Установите приложение на телефон",
      installText: "Открывайте в одно касание с главного экрана. Play Market не нужен.",
      accDeleteTitle: "Удаление аккаунта",
      accDeleteText: "Аккаунт, сохранённые телефоны и данные для входа будут удалены навсегда. Это нельзя отменить. Опубликованные сообщения о краже останутся без автора, чтобы предупреждать покупателей. Остаток на счёте тоже пропадёт.",
      accDeleteStart: "Удалить аккаунт",
      accDeletePasswordLabel: "Ваш пароль для подтверждения",
      accDeleteConfirm: "Удалить навсегда",
      accDeleted: "Ваш аккаунт удалён.",
      logout: "Выйти",
      addTitle: "Добавить телефон",
      addOtherTitle: "Регистрация телефона другого человека",
      addOtherIntro: "Сохраните телефон члена семьи или сотрудника: при пропаже вы сможете сообщить о нём, а нашедший свяжется с вами. После сохранения IMEI телефона и номер владельца вам не показываются.",
      holderNameLabel: "Имя владельца телефона",
      holderPhoneLabel: "Номер владельца телефона",
      backupPhoneLabel: "Номер второй SIM",
      backupMissing: "Номер второй SIM не указан. Без него потерянный телефон не отметить по SMS-коду: укажите его.",
      backupPhoneHint: "Если телефон потеряется, SMS-код придёт на этот номер: с ним вы отметите телефон как потерянный. SIM в самом телефоне может остаться у вора, поэтому укажите другой номер.",
      backupTag: "2-я SIM: {phone}",
      backupAdd: "Добавить номер второй SIM",
      backupEdit: "Изменить",
      contracts: {"title": "Мои договоры", "buyer": "Вы покупатель", "guarantor": "Вы поручитель", "text": "Текст договора", "agree": "Я прочитал(а) договор и согласен(на) с условиями", "getCode": "Получить SMS-код", "code": "SMS-код", "sign": "Подписать", "resend": "Отправить код ещё раз", "signed": "Подписан", "changed": "Магазин изменил договор. Прочитайте новый текст и подпишите ещё раз."},
      installments: {"title":"Мои рассрочки","soldAt":"Дата покупки","price":"Полная цена","downPayment":"Первый взнос","store":"Магазин","remaining":"Остаток долга","next":"Следующий платёж","overdue":"Просрочен","payWith":"Оплатить","schedule":"График платежей","paid":"Оплачено","paidOff":"Полностью оплачено","locked":"Телефон заблокирован. После оплаты разблокируется сам.","noOnline":"Магазин ещё не подключил онлайн-оплату. Для оплаты обратитесь в магазин:","paidBack":"Если оплата прошла, долг обновится через несколько минут."},
      details: "Подробнее",
      backupSave: "Сохранить",
      backupCancel: "Отмена",
      backupSaved: "Номер второй SIM сохранён.",
      priceNote: "Добавление телефона: {price} сум · Баланс: {balance} сум.",
      topupLink: "Пополнить кошелёк",
      holderTag: "Владелец: {name}",
      imeiLabel: "IMEI 1",
      imeiHint: "Наберите *#06# или отсканируйте штрих-код на коробке.",
      imei2Label: "IMEI 2 (если две SIM)",
      serialLabel: "Серийный номер (необязательно)",
      labelLabel: "Название (необязательно)",
      labelPlaceholder: "Например: телефон мамы",
      addBtn: "Сохранить",
      scanToFill: "Сканировать коробку",
      empty: "Телефонов пока нет.",
      statusProtected: "Сохранён",
      statusPending: "Заявка на проверке у администратора",
      statusPublished: "Опубликован в базе",
      statusRejected: "Заявка отклонена",
      reportedAs: "Статус",
      reportBtn: "Украден / Потерян",
      reportTitle: "Сообщить",
      stolen: "Украден",
      lost: "Потерян",
      descLabel: "Что случилось?",
      descPlaceholder: "Когда и где украли или потеряли (не менее 20 символов)",
      caseLabel: "Номер дела в полиции (необязательно)",
      consent: "Подтверждаю, что данные верны. Я понимаю ответственность за ложное сообщение.",
      sendReport: "Отправить",
      cancel: "Отмена",
      reportSent: "Заявка отправлена. После проверки администратором при проверке IMEI телефон будет показан как украденный.",
      foundBtn: "Найден",
      foundConfirm: "Телефон нашёлся? Заявка будет снята из базы.",
      foundDone: "Заявка снята.",
      deleteBtn: "Удалить",
      deleteConfirm: "Удалить этот телефон из списка?",
      deletePrice: "Стоимость удаления: {price} сум, спишется с кошелька.",
      checkBtn: "Проверить",
      passportBtn: "Цифровой паспорт",
      passportTitle: "Цифровой паспорт",
      passportHint: "Покупатель сканирует QR-код и сразу проверяет статус телефона.",
      added: "Телефон сохранён.",
      deleted: "Телефон удалён.",
      transfer: {
        ownedTitle: "Этот телефон зарегистрирован у другого владельца",
        ownedText: "Если вы купили телефон, переоформите его на себя: прежнему владельцу придёт SMS-код, он сообщит его вам.",
        sendBtn: "Отправить код прежнему владельцу",
        sentTo: "Код отправлен на номер {masked}. Попросите его у прежнего владельца.",
        codeLabel: "Код от прежнего владельца",
        confirmBtn: "Переоформить на меня",
        priceNote: "Стоимость переоформления: {price} сум, спишется с кошелька.",
        done: "Телефон переоформлен на вас.",
        reportOpen: "Этот телефон объявлен украденным или потерянным. Переоформить его нельзя.",
        previousOwners: "Прежние владельцы",
        storeLink: "Купленные телефоны",
        storeLinkText: "Оформляйте телефоны, купленные у людей, на магазин и так же переоформляйте их на следующего покупателя.",
      },
      handover: {
        title: "Оформить на покупателя",
        steps: ["Данные", "SMS-код", "Готово"],
        text: "При продаже переоформите телефон на покупателя: введите IMEI, номер и имя покупателя. Покупателю придёт SMS-код, он сообщит его вам. Телефон появится в его аккаунте IMEGO, а у вас останутся только скрытые имя и номер.",
        imeiLabel: "IMEI телефона",
        phoneLabel: "Номер покупателя",
        nameLabel: "Имя и фамилия покупателя",
        sendBtn: "Отправить код покупателю",
        sentTo: "Код отправлен на {masked}. Спросите его у покупателя.",
        codeLabel: "Код от покупателя",
        confirmBtn: "Оформить",
        priceNote: "Стоимость: {price} сум, спишется с кошелька.",
        done: "Оформлено: {name} · {phone}",
        newAccountHint: "Покупатель входит в IMEGO по этому номеру: на экране входа «Забыли пароль?» → SMS-код → новый пароль.",
        historyTitle: "Оформленные",
        historyEmpty: "Пока нет.",
        statusLabel: "Статус",
        cash: "За наличные",
        installment: "В рассрочку",
        installmentText: "Введите только IMEI, номер покупателя не нужен. Если другой магазин проверит IMEI, он увидит, что телефон взят в рассрочку, а также название и номер вашего магазина. Когда долг погашен, нажмите «Долг закрыт» в списке.",
        installmentBtn: "Отметить рассрочку",
        mdmText: "График платежей, напоминания и удалённая блокировка телефона при просрочке. Покупатель видит свой долг в IMEGO.",
        mdmBtn: "Оформить рассрочку (с блокировкой)",
        labelOnlyText: "Или без блокировки, только отметка «в рассрочке» на IMEI:",
        installmentDone: "Телефон отмечен как взятый в рассрочку.",
        installmentList: "Список телефонов в рассрочке",
      },
      errors: {
        INVALID_PHONE: "Введите номер полностью, с +998.",
        INVALID_NAME: "Введите имя.",
        INVALID_PASSWORD: "Пароль — не менее 6 символов.",
        PHONE_EXISTS: "Аккаунт с этим номером уже есть. Войдите.",
        INVALID_EMAIL: "Неверный email. Например: name@gmail.com",
        EMAIL_EXISTS: "Этот email уже используется в другом аккаунте.",
        INVALID_CODE: "Неверный или просроченный SMS-код. Запросите новый.",
        CODE_COOLDOWN: "Код только что отправлен. Запросите снова через минуту.",
        CODE_LIMIT: "На этот номер отправлено слишком много кодов. Попробуйте через час.",
        SMS_FAILED: "Не удалось отправить SMS. Попробуйте чуть позже.",
        INVALID_LOGIN: "Неверный номер или пароль.",
        WRONG_PASSWORD: "Неверный пароль.",
        RATE_LIMITED: "Слишком много попыток. Попробуйте позже.",
        INVALID_IMEI: "IMEI 1 неверный (15 цифр, контрольная цифра не совпадает).",
        INVALID_IMEI2: "IMEI 2 неверный или совпадает с IMEI 1.",
        INVALID_SERIAL: "Неверный серийный номер (латинские буквы и цифры).",
        INVALID_HOLDER_NAME: "Введите имя владельца телефона.",
        INVALID_HOLDER_PHONE: "Введите полный номер владельца телефона.",
        INVALID_BACKUP_PHONE: "Введите полный номер второй SIM с +998.",
        SAME_BACKUP_PHONE: "Вторая SIM должна отличаться от основного номера: при краже основная SIM остаётся в телефоне.",
        INSUFFICIENT_FUNDS: "Недостаточно средств в кошельке. Пополните его: Профиль → Кошелёк.",
        DUPLICATE: "Этот телефон уже в списке.",
        OWNED_BY_OTHER: "Этот телефон зарегистрирован у другого пользователя IMEGO.",
        NOT_OWNED: "Этот телефон ни у кого не зарегистрирован. Его можно просто добавить.",
        ALREADY_YOURS: "Этот телефон уже в вашем списке.",
        OWNER_UNREACHABLE: "Номер прежнего владельца не найден. Напишите в поддержку.",
        ALREADY_THEIRS: "Этот телефон уже в списке этого покупателя.",
        SELF: "Нельзя оформить на собственный номер.",
        LIMIT: "Можно сохранить не более 10 телефонов.",
        INVALID_DESCRIPTION: "Описание — от 20 до 1000 символов.",
        CONSENT_REQUIRED: "Поставьте отметку подтверждения.",
        ALREADY_REPORTED: "По этому телефону заявка уже отправлена.",
        REPORT_OPEN: "Сначала нажмите «Найден»: телефон с открытой заявкой удалить нельзя.",
        GENERIC: "Ошибка. Проверьте интернет и попробуйте снова.",
      },
    },
    report: {
      navLink: "Украденный телефон",
      homeCta: "Телефон украли или потеряли? Сообщите нам",
      title: "Сообщите об украденном или потерянном телефоне",
      intro: "Сообщение попадёт в базу после проверки администратором. После этого любой, кто проверит этот IMEI, увидит результат «Опасно» и не купит телефон.",
      steps: [
        "Введите IMEI телефона: он указан на коробке, в чеке или в договоре с оператором.",
        "Администратор проверит сообщение и при необходимости свяжется с вами.",
        "После подтверждения телефон будет отмечен в базе как «Опасно».",
      ],
      statusLabel: "Что случилось?",
      stolen: "Украден",
      lost: "Потерян",
      imeiLabel: "IMEI телефона",
      imeiHint: "15 цифр. С коробки, чека или если вы заранее записали его через *#06#.",
      phoneLabel: "Телефон для связи с вами",
      phoneHint: "Ваш номер видит только администратор, покупателям он не показывается.",
      descLabel: "Когда и где это произошло?",
      descPlaceholder: "Например: 28 ноября 2026, Ташкент, украли в автобусе у рынка Чорсу.",
      caseLabel: "Номер заявления в ОВД (необязательно)",
      caseHint: "Если вы подали заявление в органы внутренних дел, укажите номер — подтверждение пройдёт быстрее.",
      consent: "Подтверждаю, что телефон принадлежит мне и данные верны. Ложное сообщение вредит другому человеку и будет отклонено.",
      submit: "Отправить сообщение",
      sentTitle: "Сообщение принято",
      sentText: "Администратор его проверит. После подтверждения каждый покупатель, проверивший этот IMEI, увидит предупреждение.",
      another: "Сообщить ещё об одном телефоне",
      noImeiToggle: "Не знаю IMEI",
      withImeiToggle: "Знаю IMEI",
      noImeiHint: "Можно и без IMEI. Мы найдём телефон, сохранённый в IMEGO и привязанный к вашим номерам: подтвердите SMS-кодом, и он отметится автоматически. Если не найдём, заявка уйдёт администратору: он найдёт IMEI и добавит в базу.",
      modelLabel: "Модель телефона",
      modelPlaceholder: "Например: Samsung Galaxy A55, чёрный",
      ownerNameLabel: "Имя и фамилия",
      extraPhoneLabel: "Дополнительный номер",
      extraPhoneHint: "Если телефон найдётся, позвоним и на этот номер. Вторая SIM или номер близкого.",
      codeSentTo: "SMS-код отправлен на {masked}: к этому номеру привязан ваш телефон в IMEGO.",
      codeLabel: "SMS-код",
      confirmBtn: "Подтвердить",
      noSmsBtn: "SMS не пришло",
      autoTitle: "Телефон отмечен",
      autoText: "Отмечен телефон, привязанный к вашему номеру: {names}. После проверки администратором покупатели увидят предупреждение.",
      ticketText: "Телефон, привязанный к вашим номерам, не найден. Заявка отправлена администратору: он найдёт IMEI, добавит в базу и свяжется с вами.",
      errors: {
        INVALID_IMEI: "Неверный IMEI: проверьте 15 цифр.",
        INVALID_STATUS: "Выберите: украден или потерян.",
        INVALID_PHONE: "Введите номер телефона полностью.",
        INVALID_DESCRIPTION: "Опишите, что случилось, минимум 20 символов.",
        CONSENT_REQUIRED: "Подтвердите, что данные верны.",
        INVALID_EXTRA_PHONE: "Введите дополнительный номер полностью или оставьте пустым.",
        INVALID_MODEL: "Укажите модель телефона.",
        INVALID_NAME: "Укажите имя и фамилию.",
        INVALID_CODE: "SMS-код неверный или истёк.",
        CODE_COOLDOWN: "Код только что отправлен. Повторите через минуту.",
        CODE_LIMIT: "На этот номер отправлено слишком много кодов. Попробуйте через час.",
        SMS_FAILED: "Не удалось отправить SMS. Попробуйте чуть позже.",
        RATE_LIMITED: "Слишком много попыток. Попробуйте через час.",
        GENERIC: "Не удалось отправить. Проверьте интернет и попробуйте снова.",
      },
    },
  },
  en: {
    app: APP_STRINGS.en,
    brandName: "IMEGO",
    brandTagline: "Installment, Credit & Device Risk Verification for Uzbekistan",
    nav: {
      home: "Check IMEI",
      partner: "Partner stores",
      mainLabel: "Main menu",
      offline: "No internet. Showing the last saved data.",
      footerLabel: "Footer menu",
      themeToggle: "Light / dark mode",
      menuToggle: "Open / close menu",
      settings: "Settings",
      login: "Sign in",
      account: "Cabinet",
    },
    roles: {
      pageTitle: "Who are you?",
      pageSubtitle: "Pick a section. Each section has its own sign-in and sign-up.",
      loginBtn: "Sign in",
      registerBtn: "Sign up",
      cards: [
        {
          id: "user",
          title: "User",
          who: "Phone owner or buyer",
          points: [
            "Register the phones you own",
            "Mark a phone lost or stolen right away",
            "Prove more easily that the phone is yours",
          ],
          signInWith: "With your phone number and an SMS code",
        },
        {
          id: "partner",
          title: "Store",
          who: "A store that sells phones, including on installment",
          points: [
            "Records the IMEI of each phone sold and marks credits closed",
            "Installment sales: locks the phone remotely when a payment is late (NasiyaGuard)",
            "All in one account; opens once an admin verifies the store",
          ],
          signInWith: "With email and password",
        },
      ],
      differenceTitle: "One store account",
      difference:
        "Phone sales and installment sales share one account. Record phones in the cabinet; the \"Installment sales\" button opens the NasiyaGuard panel without a second password.",
      noAccountNeeded: "Checking an IMEI needs no account.",
    },
    statusLabels: {
      CLEAN: "Clean",
      INSTALLMENT: "On installment",
      STOLEN: "Stolen",
      LOST: "Lost",
      MDM_LOCKED: "MDM locked",
      PAID_OFF: "Paid off",
    },
    hero: {
      badge: "Installment-store registry",
      title: "Buy safely.",
      titleAccent: "Check the IMEI first!",
      subtitle:
        "Check admin-verified Uzbekistan installment-store records for active installment/credit debt (nasiya), theft, loss, or corporate MDM locks.",
      placeholder: "15-digit IMEI number",
      checkBtn: "Verify IMEI",
      checkingBtn: "Checking...",
      quickSamples: "Quick test IMEIs:",
      luhnValid: "Valid Luhn checksum (15 digits)",
      luhnInvalid: "Invalid IMEI checksum (Luhn check failed)",
      modeImei: "IMEI",
      modeSerial: "Serial number",
      serialPlaceholder: "e.g. R58N12ABCDE",
      serialHint: "The serial number is on the box and in Settings → About phone.",
      serialInvalid: "A serial number is 5–20 Latin letters or digits.",
      serialNotFound: "No installment record for this serial number. Stores do not always enter the serial, so check the IMEI too (*#06#).",
      luhnIncomplete: "Enter 15 digits",
      scanBtn: "Scan with camera",
      scanTitle: "Scan barcode",
      scanHint: "Fit the IMEI from the box or the *#06# screen in the frame, 15–20 cm away.",
      scanUnsupported: "This browser can't scan barcodes. Type the IMEI instead.",
      scanClose: "Close",
      scanPhoto: "Read from photo",
      scanTorch: "Torch",
      scanStarting: "Starting camera…",
      scanNoCode: "No IMEI found in the photo. Retake it closer, in good light, with the IMEI number clearly visible.",
      scanReadingPhoto: "Reading photo…",
      scanCameraDenied: "Camera access denied. Allow it in browser settings or read from a photo.",
      appScanTitle: "Scan",
      appScanHint: "Barcode on the box or the *#06# screen",
      appTypeLabel: "Or type the IMEI",
      whereImei: "Where is my IMEI?",
      whereImeiHint: "Dial *#06# and the number appears on screen",
      recentTitle: "Recent checks",
      recentClear: "Clear",
      disclaimerTitle: "Legal Disclaimer & Transparency",
      disclaimerText:
        "Results reflect records submitted by admin-verified installment stores and pawnshops only. Direct public APIs to private banks and installment providers are restricted—always inspect the phone yourself before paying.",
    },
    howToModal: {
      title: "How to find a phone's IMEI number",
      step1Title: "1. Fastest method: Dial *#06#",
      step1Desc:
        "Open the phone dialer and dial *#06#. IMEI 1 (and IMEI 2 for dual-SIM) will appear immediately.",
      step2Title: "2. Check inside Settings",
      step2Desc:
        "iPhone: Settings → General → About. Android: Settings → About Phone → Status / IMEI.",
      step3Title: "3. Match box and SIM tray",
      step3Desc:
        "Verify that the IMEI displayed on screen matches the retail box sticker and SIM tray engraving.",
      close: "Got it",
    },
    result: {
      cleanBadge: "NO NEGATIVE RECORDS FOUND",
      cleanTitle: "No negative records",
      cleanDesc: "No installment debt, theft or lock is recorded for this IMEI.",
      installmentBadge: "ACTIVE INSTALLMENT / CREDIT RECORD",
      installmentTitle: "Active installment",
      installmentDesc: "A partner store reports unpaid installments on this phone.",
      dangerBadge: "HIGH RISK: STOLEN / LOST",
      dangerTitle: "Stolen or lost",
      dangerDesc: "This phone has been reported stolen or lost.",
      paidOffBadge: "CREDIT CLOSED",
      paidOffTitle: "Installment fully paid off",
      paidOffDesc: "The phone was on installment, and the store confirmed full repayment.",
      overdueBadge: "CREDIT OVERDUE",
      overdueTitle: "Installment overdue",
      overdueDesc: "The store reports missed payments and has locked the phone remotely.",
      adviceTitle: "What to do",
      cleanAdvice: "Stores do not register every phone. Ask the seller for the box and papers, and inspect the phone yourself.",
      installmentAdvice: "Do not buy until it is paid off: the store can lock the phone remotely.",
      dangerAdvice: "Do not buy this phone: you could lose both the money and the phone.",
      paidOffAdvice: "Ask the seller for proof of ownership and inspect the phone yourself.",
      overdueAdvice: "Do not buy until the debt is settled. Contact the store first.",
      copyImei: "Copy IMEI",
      copiedImei: "IMEI copied",
      deviceSpecs: "Device",
      modelUnknown: "This model is not in our device database yet. It does not affect the installment and theft check.",
      tac: "TAC Code",
      recordDetails: "Database Record Details",
      source: "Source",
      storeName: "Store / Reporter",
      reportedDate: "Reported Date",
      contractNumber: "Contract / Case #",
      notes: "Notes",
      contact: "Contact",
      checklistTitle: "Buyer's Interactive Anti-Fraud Checklist",
      checkAnother: "Check another IMEI",
      sourceMdm: "Confirmed by the store's MDM system",
      sourcePartner: "Entered by a partner store",
      sourceCommunity: "User report (approved by admin)",
      callStore: "Call the store",
      paidOffHistory: "{count} earlier installment contract(s) for this device were fully paid and closed.",
      soldByStore: "This phone was sold by the store «{store}» on {date} (a legal sale).",
      notFoundBadge: "NOT IN IMEGO DATABASE",
      notFoundTitle: "This IMEI is not in the IMEGO database",
      notFoundDesc:
        "No store and no owner has registered this phone in IMEGO, so there is no data on it.",
      notFoundWarningTitle: "That doesn't make it safe",
      notFoundWarning: "Ask the seller for the box and papers before you buy.",
      ownerRegistered: "The owner has registered this phone in IMEGO.",
      summaryCredit: "Installment",
      summaryTheft: "Theft / loss",
      summaryRecords: "Records on the platform",
      summaryNone: "None on record",
      summaryActive: "Active",
      summaryOverdue: "Overdue",
      summaryClosed: "Closed",
      summaryReported: "Reported",
      summaryTimes: "{count}",
      dualSimHint: "On a dual-SIM phone, check both IMEIs.",
      imeiNumber: "IMEI number",
      checkedAt: "Checked at",
      checkedOk: "Lookup completed",
      photoCredit: "Photo",
      share: "Share result",
      copied: "Link copied",
      shareText: "IMEI check result",
      serverError: "Check failed. Check your internet connection and try again.",
      imeiLabel: "Phone IMEI number",
      disputeOpen: "Dispute this record",
      disputeTitle: "Dispute this record",
      disputeDesc: "If the installment is paid off or the IMEI was entered by mistake, tell us. An admin checks with the store and contacts you.",
      disputePhone: "Your phone number",
      disputeMessage: "What is wrong? (e.g. fully paid off in March 2025)",
      disputeSubmit: "Send dispute",
      disputeSent: "Dispute received. An admin will contact you soon.",
      disputeError: "Could not send. Check the phone number and message (at least 10 characters).",
    },
    howItWorks: [
      {
        title: "Stores register instantly",
        desc: "A store that sells a phone on installment registers it in the MDM panel — it shows here as \"on installment\" at once, and turns \"credit closed\" automatically when fully paid.",
      },
      {
        title: "IMEI is verified mathematically",
        desc: "The 15-digit IMEI is checked with the Luhn algorithm, and the first 8 digits (TAC) identify the phone model.",
      },
      {
        title: "Buyer-side checks",
        desc: "Even with no record, check the phone yourself before paying: signed out of iCloud/Google, no MDM profile, and the IMEI matches the box.",
      },
    ],
    home: {
      trustChips: ["Luhn + TAC check", "Real-time MDM sync", "No buyer data needed", "Free, 24/7"],
      featuresHeading: "Why check the IMEI?",
      features: [
        { title: "Partner store registry", desc: "Stores register IMEIs sold on installment and mark the credit closed once paid off." },
        { title: "NasiyaGuard MDM", desc: "Integrated with the store's MDM: a phone on installment is detected instantly." },
        { title: "Verified stores only", desc: "Only admin-verified installment stores add data. Everyone else can only check." },
        { title: "Buyer checklist", desc: "5 checks to do on the phone yourself before you pay." },
      ],
      verdictHeading: "What the result means",
      verdicts: [
        { title: "Clean", desc: "No active installment, block or theft record. Still complete the checklist." },
        { title: "On installment", desc: "Unpaid installment on this phone. Don't buy until it's closed — the store can lock it." },
        { title: "Overdue", desc: "Installment payment is overdue and the store locked the phone. Don't buy until it's settled." },
        { title: "High risk", desc: "Reported stolen or lost. Do not buy." },
        { title: "Credit closed", desc: "Was on installment, fully paid. Check other risks with the checklist." },
        { title: "Not in database", desc: "The phone isn't registered in IMEGO, so there's no data on it. Not a guarantee of safety: complete the checklist." },
      ],
      howHeading: "How it works",
      rolesHeading: "Who does what?",
      buyerRole: { title: "Buyers and street shops", desc: "Check an IMEI for free before buying. No sign-up needed, and they cannot add data." },
      storeRole: { title: "Installment and credit stores", desc: "Register phones sold on installment, mark the credit closed when paid off, and check too. Records go live once an admin verifies the store.", cta: "Register as a store" },
      faqHeading: "Frequently asked questions",
      faq: [
        { q: "What is an IMEI and how do I find it?", a: "An IMEI is the unique 15-digit number of every phone. Dial *#06# or open Settings → About phone. A dual-SIM phone has two IMEIs — check both." },
        { q: "How can I tell if a phone is on installment?", a: "Enter its IMEI on this page. An \"On installment\" result means a store reported an unpaid installment plan for this phone: until it is paid off, the phone can be locked remotely." },
        { q: "Is the check paid? Do I need to sign up?", a: "No. Checks are free for buyers, available 24/7, and need no sign-up. No personal data is requested." },
        { q: "Where does the data come from?", a: "Only installment stores and pawnshops verified by an admin add records. There is no direct access to the closed databases of banks or private installment companies." },
        { q: "If the result is \"Clean\", is the phone fully safe?", a: "\"Clean\" means the database has no negative record. Before paying, still run the 5-point checklist: signed out of iCloud/Google, no MDM profile, and the IMEI matches the box." },
        { q: "What if the record about my phone is wrong?", a: "Send a dispute with the \"Dispute this record\" button under the result. An admin checks with the store and contacts you." },
        { q: "How is IMEGO different from UzIMEI (uzimei.uz)?", a: "UzIMEI is the government system: it shows whether a phone is registered in Uzbekistan and will keep mobile service. IMEGO shows, from records added by installment stores and owners, whether a phone is on installment, stolen or lost. Check both before you buy." },
      ],
    },
    checklistItems: [
      {
        id: "account",
        title: "Verify iCloud / Google / Mi Account is fully signed out",
        detail:
          "Ask the seller to disable Find My iPhone / Google FRP and perform a factory reset in front of you.",
      },
      {
        id: "mdm",
        title: "Inspect Settings → General → VPN & Device Management for MDM",
        detail:
          "On iOS check Device Management profiles; on Android/Samsung check for PayJoy, Knox Guard (KG State), or store lock apps.",
      },
      {
        id: "match",
        title: "Match *#06# IMEI with retail box and SIM tray",
        detail:
          "Confirm the on-screen IMEI matches both the physical box label and SIM tray.",
      },
      {
        id: "uzimei",
        title: "Confirm UzIMEI (uzimei.uz) customs registration",
        detail:
          "Both SIM slots must be registered in Uzbekistan's UzIMEI system to prevent network disconnection.",
      },
      {
        id: "receipt",
        title: "Request original purchase receipt, warranty & seller ID",
        detail:
          "Verify the seller's ID and, if previously bought on installment, demand a paid-off clearance letter.",
      },
    ],
    partnerPage: {
      title: "Partner Store Dashboard",
      subtitle:
        "Verified mobile shops and installment businesses can add sold devices, mark them PAID_OFF when settled, and monitor lookup analytics.",
      loginTab: "Sign In",
      registerTab: "Register Store",
      demoCredentials: "Demo Partner Credentials:",
      email: "Email",
      loginId: "Phone number (or old email)",
      password: "Password",
      name: "Contact Person Name",
      storeName: "Store Name",
      city: "City",
      phone: "Phone",
      address: "Address",
      loginBtn: "Sign In to Dashboard",
      registerBtn: "Register Partner Store",
      logoutBtn: "Sign Out",
      verifiedBadge: "Verified Partner",
      pendingBadge: "Pending Admin Verification",
      statsTotal: "Total Logged IMEIs",
      statsActive: "Active Installment",
      statsPaidOff: "Paid Off",
      statsChecks: "Buyer Lookups",
      addSingleTitle: "Add Single IMEI",
      bulkTitle: "Bulk IMEI Upload",
      bulkHint:
        "One phone per line: IMEI, [IMEI 2], contract number, notes. IMEI 2 is optional.",
      markPaidOff: "Mark Paid Off",
      paidOffLabel: "Paid Off",
      recordsTitle: "Your Store IMEI Records",
      mdmHint: "Have an older NasiyaGuard login? Sign in with it",
      mdmCardTitle: "Installment sales",
      mdmCardText: "Sell on installment: payment schedule, reminders and remote locking when a payment is late (NasiyaGuard). Same account, no second password.",
      mdmCardBtn: "Open installment panel",
      stockCardTitle: "Stock and till",
      stockCardText: "Add your shop's phones to the stock for free by scanning the IMEI, then sell them from here.",
      stockCardBtn: "Open stock",
      walletCardTitle: "Wallet: {balance} so'm",
      walletCardText: "Each record is paid from the wallet. See balance and history.",
      lostCardTitle: "Customer's phone status (SMS code)",
      lostCardText: "Send a code to the customer's number and use it to mark their phone stolen, lost or found.",
      taxId: "Tax ID: STIR (9 digits) or PINFL (14 digits)",
      imei2Placeholder: "IMEI 2 (second SIM, optional)",
      serialPlaceholder: "Serial number (optional, recommended)",
      deleteRecord: "Delete",
      deleteConfirm: "Delete this record permanently? Only delete it if it was entered by mistake.",
      alertsTitle: "Check alerts",
      alertsHint: "When someone checks the IMEI of a phone you sold on installment, it shows here. The phone may be up for resale.",
      alertsEmpty: "None of your active installment phones has been checked yet.",
      telegramConnect: "Connect Telegram",
      telegramConnected: "Telegram connected: you get check alerts",
      telegramUnavailable: "The Telegram bot is not configured yet.",
      imeiLabel: "IMEI",
      imeiPlaceholder: "15-digit IMEI",
      statusLabel: "Status",
      statusSold: "Sold",
      contractLabel: "Contract no.",
      noteLabel: "Notes",
      notePlaceholder: "E.g. 12-month installment",
      addBtn: "Add",
      bulkBtn: "Upload list",
      colModel: "Model",
      colContract: "Contract",
      colStatus: "Status",
      colChecks: "Checks",
      colAction: "Action",
      addedActive: "IMEI added and active right away.",
      addedPending: "IMEI added. Buyers see it once your store is verified.",
      insufficientFunds: "Not enough money in the wallet. Top it up in Profile → Wallet.",
      duplicateRecord: "This IMEI already has an open record in your store. Not added, nothing charged.",
      bulkResult: "Added: {created}. Errors (Luhn): {errors}.",
      recordsEmpty: "No IMEIs yet. Add the first phone you sold on installment with the form above.",
      actionFailed: "That didn't work. Refresh the page and try again.",
    },
    b2b: {
      badge: "B2B Zero-PII Installment API",
      title: "IMEI Check API without personal data (Zero-PII)",
      introBefore:
        "Installment platforms, banks and pawnshops can share whether a device is on active credit (TRUE / FALSE) without revealing the customer's name, phone or contract number, using only an",
      introAfter:
        "hash. This fully complies with banking-secrecy and personal-data law.",
      features: [
        { title: "No customer data exposed", desc: "The API response never contains a name, passport, phone number or debt amount." },
        { title: "SHA-256 hash protocol", desc: "The IMEI is hashed in the browser or on the partner's server and never sent as plain text." },
        { title: "Reduces defaults", desc: "When an installment phone can't be resold, payment discipline goes up." },
      ],
      sandboxTitle: "Live API sandbox",
      presetInstallment: "Active installment IMEI",
      presetBlocked: "Blocked / stolen",
      presetClean: "Clean IMEI",
      imeiPlaceholder: "15-digit IMEI",
      keyLabel: "API key (x-api-key)",
      keyPlaceholder: "Your partner API key",
      keyNote: "Enter the partner API key issued to you. It is used for this request only and never stored.",
      runBtn: "Hash & Test API",
      running: "Requesting...",
      curlTitle: "cURL integration example",
      copy: "Copy",
      copied: "Copied",
      requestFailed: "The request failed. Check your connection and try again.",
    },
    auth: {
      loginTitle: "Sign in to your cabinet",
      loginSubtitle: "Manage the phones you sold on installment.",
      registerTitle: "Register your store",
      registerSubtitle: "It takes 2 minutes. Once an admin checks your tax ID, buyers see your records.",
      panelTitle: "A phone on installment should not be resold",
      panelText: "Enter the IMEI once: anyone who checks it sees \"on installment\" right away.",
      sectionStore: "Store details",
      sectionAccount: "Sign-in details",
      showPassword: "Show password",
      hidePassword: "Hide password",
      passwordHint: "At least 6 characters",
      taxIdHint: "STIR for a company (9 digits) or PINFL for a sole trader (14 digits)",
      submitting: "Sending...",
      noAccount: "No account yet?",
      haveAccount: "Already have an account?",
      reviewNote: "After you apply, an admin checks your store. Until then your IMEIs are saved but hidden from buyers.",
      errInvalid: "Wrong email or password.",
      errEmailExists: "An account with this email already exists. Sign in instead.",
      errTooMany: "Too many attempts. Try again in a few minutes.",
      errNotPartner: "This account has no installment store profile.",
      errNotAdmin: "This account has no admin rights.",
      adminApprovalWait: "An approval request was sent to the Telegram bot. Tap «Ruxsat berish» (3 minutes).",
      adminApprovalDenied: "Sign-in was denied in Telegram.",
      adminApprovalExpired: "The approval timed out. Sign in again.",
      errGeneric: "Something went wrong. Check your connection and try again.",
      errTaxId: "STIR must be 9 digits, or PINFL 14 digits.",
      adminTitle: "Admin panel",
      adminSubtitle: "Store verification, disputes and moderation.",
      adminBtn: "Sign in to admin",
      benefits: [
        "Add IMEIs one by one or in bulk (CSV)",
        "Alert in the cabinet and Telegram when a phone is checked",
        "Mark as paid off with one click",
      ],
    },
    adminPage: {
      title: "Admin Moderation Panel",
      subtitle:
        "Verify installment stores, review records from unverified stores, and track platform metrics.",
      loginHint: "Sign in using an Admin account:",
      statsChecksToday: "Checks Today",
      statsFlagged: "Flagged Devices Prevented",
      statsPending: "Pending Reports",
      statsPartners: "Active Verified Partners",
      pendingReportsTitle: "Pending IMEI Reports",
      partnersTitle: "Partner Store Accounts",
      approve: "Approve",
      reject: "Reject",
      verifyPartner: "Verify Partner",
      revokePartner: "Revoke Verification",
      noPending: "No pending reports awaiting moderation.",
      disputesTitle: "Buyer disputes",
      noDisputes: "No open disputes.",
      resolveDispute: "Resolved",
      rejectRecord: "Reject record",
      rejectRecordConfirm: "The store's record for {imei} will be rejected and no longer shown to buyers. Continue?",
      taxIdLabel: "Tax ID",
      colStore: "Store",
      colCityContact: "City / Contact",
      colOwner: "Owner",
      colRecords: "Records",
      proof: "Proof",
      ownerReport: "Owner report",
      noPartners: "No stores have registered yet.",
      statusVerified: "Verified",
      statusPending: "Pending",
    },
    appUpdate: {
      title: "A new version is out",
      text: "IMEGO {version} is ready. Update the app to get the new features and fixes.",
      forceText: "This version of the app is out of date. Install version {version} to continue.",
      button: "Update",
      later: "Later",
    },
    install: {
      title: "Install the IMEGO app",
      desc: "One-tap scan and check from your home screen.",
      button: "Install",
      iosHint: "Tap Share at the bottom of Safari, then choose “Add to Home Screen”.",
      dismiss: "Close",
      guideLink: "How to install?",
      pageTitle: "Install the app on your phone",
      pageIntro: "The Android app is on Google Play. On iPhone, add the site to your home screen: you get an icon and it opens in its own window.",
      playText: "The easiest way: install the official app from the store for free.",
      playButton: "Open in Google Play",
      installedTitle: "The app is installed",
      installedText: "You are using IMEGO as an app. Nothing else to do.",
      readyTitle: "Your phone is ready to install",
      androidTitle: "Android: Chrome, Samsung Internet",
      androidSteps: ["Open imei.temdon.uz in Chrome.", "Tap the “Install” button below, or choose “Install app” in the ⋮ menu.", "Confirm “Install”: the icon appears on your home screen."],
      iosTitle: "iPhone and iPad (Safari)",
      iosSteps: ["Open imei.temdon.uz in Safari.", "Tap Share at the bottom (the square with an up arrow).", "Choose “Add to Home Screen”, then “Add”."],
      inAppTitle: "Opened inside Telegram or Instagram?",
      inAppText: "In-app browsers can't install apps. Choose “Open in browser” from the menu (“⋮” or “…”), or copy the link into Chrome/Safari.",
      inAppDetected: "This page is open in an in-app browser, which can't install apps. Copy the link and open it in Chrome or Safari.",
      copyLink: "Copy link",
      copied: "Copied",
      updateTitle: "Updates arrive by themselves",
      updateText: "No reinstalling: every time you open it, the latest version runs.",
      yourDevice: "Your device",
    },
    footer: {
      privacy: "Privacy policy",
      legal:
        "© 2026 IMEGO · TGROUP LLC, tax ID 312 963 267, Chust. Operates on installment-store records and is not an official government or bank registry.",
      uzimeiNote:
        "Always verify official carrier registration independently at uzimei.uz.",
    },
    myPhones: {
      navLink: "My phones",
      title: "My phones",
      subtitle: "Save and protect your phones",
      stats: { total: "All", saved: "Saved", reported: "Reported" },
      intro: "While your phone is still in your hands, save its IMEIs. If it is stolen or lost, report it with one tap — no need to remember the IMEI.",
      authTitle: "Sign in or sign up",
      authIntro: "With your phone number and a password. Only the admin sees your number; buyers never do.",
      tabLogin: "Sign in",
      tabRegister: "Sign up",
      phoneLabel: "Phone number",
      phoneHint: "For example: +998 90 123 45 67",
      nameLabel: "Your name",
      passwordLabel: "Password",
      loginBtn: "Sign in",
      registerBtn: "Sign up",
      loading: "Sending...",
      sendCode: "Get SMS code",
      codeLabel: "SMS code",
      codeSent: "A 4-digit code was sent to {phone}. It is valid for 5 minutes.",
      resendCode: "Resend code",
      forgotLink: "Forgot password?",
      resetTitle: "Reset password",
      resetIntro: "We'll text a code to your number, then you set a new password.",
      newPasswordLabel: "New password",
      resetBtn: "Update password",
      backToLogin: "Back to sign in",
      loginIdLabel: "Phone number or email",
      loginIdHint: "You can also sign in with the email added to your account.",
      emailLabel: "Email (optional)",
      emailHint: "Add it to sign in with email instead of your phone number.",
      accountTitle: "Account",
      accountPhone: "Phone",
      accountEmail: "Sign-in email",
      emailNone: "Not added",
      emailAdd: "Add email",
      emailChange: "Change",
      emailRemove: "Remove",
      emailSave: "Save",
      emailSaved: "Email saved. You can now sign in with it too.",
      emailRemoved: "Email removed.",
      installTitle: "Install the app on your phone",
      installText: "Open it in one tap from your home screen. No Play Store needed.",
      accDeleteTitle: "Delete account",
      accDeleteText: "Your account, saved phones and sign-in details are deleted for good. This cannot be undone. Published theft reports stay up without your name so buyers are still warned. Any money left on the account is lost too.",
      accDeleteStart: "Delete account",
      accDeletePasswordLabel: "Your password to confirm",
      accDeleteConfirm: "Delete for good",
      accDeleted: "Your account has been deleted.",
      logout: "Sign out",
      addTitle: "Add a phone",
      addOtherTitle: "Register another person's phone",
      addOtherIntro: "Save a family member's or employee's phone: if it is lost you can report it, and whoever finds it can reach you. Once saved, its IMEI and the holder's number are not shown to you.",
      holderNameLabel: "Phone holder's name",
      holderPhoneLabel: "Phone holder's number",
      backupPhoneLabel: "Second SIM number",
      backupMissing: "No second SIM number yet. Without it you cannot mark a lost phone by SMS code: add it.",
      backupPhoneHint: "If the phone is lost, the SMS code comes to this number and you mark the phone lost with it. The SIM inside the phone may stay with the thief, so enter a different number.",
      backupTag: "SIM 2: {phone}",
      backupAdd: "Add second SIM number",
      backupEdit: "Change",
      contracts: {"title": "My contracts", "buyer": "You are the buyer", "guarantor": "You are the guarantor", "text": "Contract text (in Uzbek)", "agree": "I have read the contract and agree to its terms", "getCode": "Get SMS code", "code": "SMS code", "sign": "Sign", "resend": "Send the code again", "signed": "Signed", "changed": "The store changed the contract. Read the new text and sign again."},
      installments: {"title":"My installments","soldAt":"Purchase date","price":"Full price","downPayment":"Down payment","store":"Store","remaining":"Debt left","next":"Next payment","overdue":"Overdue","payWith":"Pay","schedule":"Payment schedule","paid":"Paid","paidOff":"Fully paid","locked":"The phone is locked. It unlocks by itself after payment.","noOnline":"The store has not connected online payment yet. To pay, contact the store:","paidBack":"If the payment went through, the debt updates within a few minutes."},
      details: "Details",
      backupSave: "Save",
      backupCancel: "Cancel",
      backupSaved: "Second SIM number saved.",
      priceNote: "Adding a phone: {price} so'm · Balance: {balance} so'm.",
      topupLink: "Top up the wallet",
      holderTag: "Holder: {name}",
      imeiLabel: "IMEI 1",
      imeiHint: "Dial *#06# or scan the barcode on the box.",
      imei2Label: "IMEI 2 (dual SIM)",
      serialLabel: "Serial number (optional)",
      labelLabel: "Name (optional)",
      labelPlaceholder: "For example: Mum's phone",
      addBtn: "Save",
      scanToFill: "Scan the box",
      empty: "No phones yet.",
      statusProtected: "Saved",
      statusPending: "Report under admin review",
      statusPublished: "Published in the registry",
      statusRejected: "Report rejected",
      reportedAs: "Status",
      reportBtn: "Stolen / Lost",
      reportTitle: "Report",
      stolen: "Stolen",
      lost: "Lost",
      descLabel: "What happened?",
      descPlaceholder: "When and where it was stolen or lost (at least 20 characters)",
      caseLabel: "Police case number (optional)",
      consent: "I confirm the details are true and understand I am responsible for a false report.",
      sendReport: "Send report",
      cancel: "Cancel",
      reportSent: "Report sent. Once an admin approves it, an IMEI check will show the phone as stolen.",
      foundBtn: "Found",
      foundConfirm: "Got the phone back? The report will be removed from the registry.",
      foundDone: "Report removed.",
      deleteBtn: "Delete",
      deleteConfirm: "Remove this phone from your list?",
      deletePrice: "Removing costs {price} so'm from your wallet.",
      checkBtn: "Check",
      passportBtn: "Digital passport",
      passportTitle: "Digital passport",
      passportHint: "A buyer scans the QR code to check this phone's status instantly.",
      added: "Phone saved.",
      deleted: "Phone removed.",
      transfer: {
        ownedTitle: "This phone is registered to another owner",
        ownedText: "If you bought it, transfer it to your name: the previous owner gets an SMS code and tells it to you.",
        sendBtn: "Send code to the previous owner",
        sentTo: "Code sent to {masked}. Ask the previous owner for it.",
        codeLabel: "Code from the previous owner",
        confirmBtn: "Transfer to me",
        priceNote: "Transfer fee: {price} UZS, paid from your wallet.",
        done: "The phone is now in your name.",
        reportOpen: "This phone is reported stolen or lost. It cannot be transferred.",
        previousOwners: "Previous owners",
        storeLink: "Bought phones",
        storeLinkText: "Put phones you bought from people in the store's name, and pass them on to the next buyer the same way.",
      },
      handover: {
        title: "Register to a buyer",
        steps: ["Details", "SMS code", "Done"],
        text: "When you sell a phone, put it in the buyer's name: enter the IMEI and the buyer's number and full name. The buyer gets an SMS code and tells it to you. The phone shows in their IMEGO account; you keep only the masked name and number.",
        imeiLabel: "Phone IMEI",
        phoneLabel: "Buyer's phone number",
        nameLabel: "Buyer's full name",
        sendBtn: "Send the buyer a code",
        sentTo: "Code sent to {masked}. Ask the buyer for it.",
        codeLabel: "Code from the buyer",
        confirmBtn: "Register",
        priceNote: "Price: {price} UZS, paid from your wallet.",
        done: "Registered: {name} · {phone}",
        newAccountHint: "The buyer signs in to IMEGO with this number: on the sign-in screen, \"Forgot password?\" → SMS code → new password.",
        historyTitle: "Registered",
        historyEmpty: "None yet.",
        statusLabel: "Status",
        cash: "Paid in cash",
        installment: "On installments",
        installmentText: "Enter only the IMEI; the buyer's number is not needed. When another store checks the IMEI it sees the phone is on installments, with your store's name and number. Once the debt is paid, press \"Mark Paid Off\" in the list.",
        installmentBtn: "Mark as installment",
        mdmText: "Payment schedule, reminders and remote locking when a payment is late. The buyer sees the debt in IMEGO.",
        mdmBtn: "Open an installment sale (with locking)",
        labelOnlyText: "Or without locking, only mark the IMEI as on installments:",
        installmentDone: "The phone is marked as on installments.",
        installmentList: "Phones on installments",
      },
      errors: {
        INVALID_PHONE: "Enter the full number with +998.",
        INVALID_NAME: "Enter your name.",
        INVALID_PASSWORD: "Password must be at least 6 characters.",
        PHONE_EXISTS: "An account with this number exists. Sign in instead.",
        INVALID_EMAIL: "Invalid email. For example: name@gmail.com",
        EMAIL_EXISTS: "This email is already used by another account.",
        INVALID_CODE: "Wrong or expired SMS code. Request a new one.",
        CODE_COOLDOWN: "A code was just sent. Request again in a minute.",
        CODE_LIMIT: "Too many codes sent to this number. Try again in an hour.",
        SMS_FAILED: "Couldn't send the SMS. Try again shortly.",
        INVALID_LOGIN: "Wrong phone number or password.",
        WRONG_PASSWORD: "Wrong password.",
        RATE_LIMITED: "Too many attempts. Try again later.",
        INVALID_IMEI: "IMEI 1 is invalid (15 digits, check digit does not match).",
        INVALID_IMEI2: "IMEI 2 is invalid or the same as IMEI 1.",
        INVALID_SERIAL: "Invalid serial number (Latin letters and digits).",
        INVALID_HOLDER_NAME: "Enter the phone holder's name.",
        INVALID_HOLDER_PHONE: "Enter the phone holder's full number.",
        INVALID_BACKUP_PHONE: "Enter the full second SIM number with +998.",
        SAME_BACKUP_PHONE: "The second SIM must differ from the main number: a stolen phone keeps its main SIM.",
        INSUFFICIENT_FUNDS: "Not enough money in the wallet. Top it up in Profile → Wallet.",
        DUPLICATE: "This phone is already in your list.",
        OWNED_BY_OTHER: "This phone is registered to another IMEGO user.",
        NOT_OWNED: "No one has registered this phone. You can simply add it.",
        ALREADY_YOURS: "This phone is already in your list.",
        OWNER_UNREACHABLE: "The previous owner's number was not found. Contact support.",
        ALREADY_THEIRS: "This phone is already in this buyer's list.",
        SELF: "You can't register it to your own number.",
        LIMIT: "You can save up to 10 phones.",
        INVALID_DESCRIPTION: "Description must be 20–1000 characters.",
        CONSENT_REQUIRED: "Tick the confirmation box.",
        ALREADY_REPORTED: "A report for this phone was already sent.",
        REPORT_OPEN: "Press \"Found\" first: a phone with an open report cannot be deleted.",
        GENERIC: "Something went wrong. Check your connection and try again.",
      },
    },
    report: {
      navLink: "Stolen phone",
      homeCta: "Phone stolen or lost? Report it",
      title: "Report a stolen or lost phone",
      intro: "Your report enters the database after an admin reviews it. From then on, anyone who checks this IMEI sees a \"Danger\" result and won't buy the phone.",
      steps: [
        "Enter the phone's IMEI: it is on the box, the receipt or the carrier contract.",
        "An admin reviews the report and contacts you if needed.",
        "Once approved, the phone shows as \"Danger\" in the database.",
      ],
      statusLabel: "What happened?",
      stolen: "Stolen",
      lost: "Lost",
      imeiLabel: "Phone IMEI",
      imeiHint: "15 digits. From the box, the receipt, or if you noted it earlier via *#06#.",
      phoneLabel: "Your contact phone",
      phoneHint: "Only the admin sees your number; buyers never do.",
      descLabel: "When and where did it happen?",
      descPlaceholder: "E.g. 28 November 2026, Tashkent, stolen on a bus near Chorsu bazaar.",
      caseLabel: "Police report number (optional)",
      caseHint: "If you filed a police report, add its number — approval goes faster.",
      consent: "I confirm the phone is mine and the details are true. A false report harms someone else and will be rejected.",
      submit: "Send report",
      sentTitle: "Report received",
      sentText: "An admin will review it. Once approved, every buyer who checks this IMEI will see a warning.",
      another: "Report another phone",
      noImeiToggle: "I don't know the IMEI",
      withImeiToggle: "I know the IMEI",
      noImeiHint: "You can report without the IMEI. We look for a phone saved in IMEGO under your numbers: confirm with an SMS code and it is marked automatically. If none is found, the report goes to an admin, who finds the IMEI and adds it.",
      modelLabel: "Phone model",
      modelPlaceholder: "For example: Samsung Galaxy A55, black",
      ownerNameLabel: "Your full name",
      extraPhoneLabel: "Extra phone number",
      extraPhoneHint: "If the phone is found, we also call this number. A second SIM or a relative's number.",
      codeSentTo: "SMS code sent to {masked}: a phone saved in IMEGO is linked to this number.",
      codeLabel: "SMS code",
      confirmBtn: "Confirm",
      noSmsBtn: "No SMS came",
      autoTitle: "Your phone is marked",
      autoText: "Marked the phone linked to your number: {names}. Once an admin approves it, buyers who check it see a warning.",
      ticketText: "No phone is linked to your numbers. The report went to an admin, who will find the IMEI, add it and contact you.",
      errors: {
        INVALID_IMEI: "Invalid IMEI: check the 15 digits.",
        INVALID_STATUS: "Choose stolen or lost.",
        INVALID_PHONE: "Enter your full phone number.",
        INVALID_DESCRIPTION: "Describe what happened in at least 20 characters.",
        CONSENT_REQUIRED: "Confirm the details are true.",
        INVALID_EXTRA_PHONE: "Enter the full extra number or leave it empty.",
        INVALID_MODEL: "Enter the phone model.",
        INVALID_NAME: "Enter your full name.",
        INVALID_CODE: "The SMS code is wrong or expired.",
        CODE_COOLDOWN: "A code was just sent. Try again in a minute.",
        CODE_LIMIT: "Too many codes to this number. Try again in an hour.",
        SMS_FAILED: "Could not send the SMS. Try again shortly.",
        RATE_LIMITED: "Too many attempts. Try again in an hour.",
        GENERIC: "Couldn't send. Check your connection and try again.",
      },
    },
  },
};

export const DICTIONARIES: Record<Locale, Dictionary> = {
  ...BASE_DICTIONARIES,
  "uz-Cyrl": transliterateDeep(BASE_DICTIONARIES.uz),
};

/** The App Store build has no wallet (App Review 3.1.1), so "not enough money" must not send people to it. */
export function withoutWalletPitch(t: Dictionary): Dictionary {
  const firstSentence = (text: string) => `${text.split(". ")[0].replace(/\.$/, "")}.`;
  return {
    ...t,
    partnerPage: { ...t.partnerPage, insufficientFunds: firstSentence(t.partnerPage.insufficientFunds) },
    myPhones: { ...t.myPhones, errors: { ...t.myPhones.errors, INSUFFICIENT_FUNDS: firstSentence(t.myPhones.errors.INSUFFICIENT_FUNDS) } },
  };
}
