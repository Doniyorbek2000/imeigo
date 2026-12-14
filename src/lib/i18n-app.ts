/** Strings for the installed-app screens (home, history, profile, settings). The Cyrillic copy is derived from uz. */
export interface AppStrings {
  tabs: { home: string; check: string; history: string; profile: string };
  home: {
    heroTitle: string;
    heroCta: string;
    tiles: { register: string; registerOther: string; lost: string; found: string };
    adsLabel: string;
    recentTitle: string;
    seeAll: string;
    recentEmpty: string;
    notifications: string;
  };
  history: {
    title: string;
    total: string;
    filters: { all: string; clean: string; risky: string };
    empty: string;
    emptyCta: string;
    clear: string;
    localNote: string;
  };
  profile: {
    title: string;
    guestTitle: string;
    guestText: string;
    loginBtn: string;
    statPhones: string;
    statChecks: string;
    statReports: string;
    myPhones: string;
    history: string;
    partnerPanel: string;
    installmentPanel: string;
    adminPanel: string;
    support: string;
    settings: string;
    privacy: string;
    logout: string;
    telegram: string;
    telegramError: string;
    wallet: string;
  };
  wallet: {
    title: string;
    balance: string;
    priceLine: string;
    freeLine: string;
    topupTitle: string;
    amountLabel: string;
    payme: string;
    paymeSoon: string;
    adminTopup: string;
    history: string;
    empty: string;
    kinds: { TOPUP: string; CHARGE: string; REFUND: string };
    errors: { BAD_AMOUNT: string; GENERIC: string };
  };
  settings: {
    title: string;
    language: string;
    appearance: string;
    light: string;
    dark: string;
    supportTitle: string;
    supportText: string;
    telegramBtn: string;
  };
  notifications: {
    title: string;
    empty: string;
    emptyHint: string;
    guest: string;
    telegramCta: string;
    report: { PENDING: string; PUBLISHED: string; REJECTED: string };
    foundTitle: string;
  };
  found: {
    title: string;
    intro: string;
    imeiLabel: string;
    imeiHint: string;
    nameLabel: string;
    phoneLabel: string;
    messageLabel: string;
    messagePlaceholder: string;
    consent: string;
    submit: string;
    matchedTitle: string;
    matchedText: string;
    unmatchedTitle: string;
    unmatchedText: string;
    another: string;
    errors: Record<"INVALID_IMEI" | "INVALID_NAME" | "INVALID_PHONE" | "CONSENT_REQUIRED" | "RATE_LIMITED" | "GENERIC", string>;
  };
  back: string;
}

export const APP_STRINGS: Record<"uz" | "ru" | "en", AppStrings> = {
  uz: {
    tabs: { home: "Bosh sahifa", check: "Tekshirish", history: "Tarix", profile: "Profil" },
    home: {
      heroTitle: "Telefon holatini tekshiring — xavfsiz bo'ling!",
      heroCta: "Tekshirish",
      tiles: { register: "Ro'yxatdan o'tkazish", registerOther: "Boshqa shaxs telefonini ro'yxatdan o'tkazish", lost: "Yo'qolgan deb belgilash", found: "Topib olingan telefon" },
      adsLabel: "Reklama",
      recentTitle: "So'nggi faoliyatlar",
      seeAll: "Barchasi",
      recentEmpty: "Hali tekshiruv yo'q. Birinchi telefoningizni tekshiring.",
      notifications: "Bildirishnomalar",
    },
    history: {
      title: "Tarix",
      total: "Jami: {count} ta",
      filters: { all: "Barchasi", clean: "Toza", risky: "Xavfli / nasiya" },
      empty: "Tarix bo'sh",
      emptyCta: "IMEI tekshirish",
      clear: "Tarixni tozalash",
      localNote: "Tarix faqat shu qurilmada saqlanadi.",
    },
    profile: {
      title: "Mening profilim",
      guestTitle: "Profilga kiring",
      guestText: "Telefonlaringizni saqlash, yo'qolganda bir bosishda xabar berish va arizalarni kuzatish uchun kiring.",
      loginBtn: "Kirish yoki ro'yxatdan o'tish",
      statPhones: "Telefon",
      statChecks: "Tekshiruv",
      statReports: "Faol ariza",
      myPhones: "Mening telefonlarim",
      history: "Tekshiruvlar tarixi",
      partnerPanel: "Do'kon kabineti",
      installmentPanel: "Nasiya savdo paneli",
      adminPanel: "Admin panel",
      support: "Qo'llab-quvvatlash",
      settings: "Sozlamalar",
      privacy: "Maxfiylik siyosati",
      logout: "Chiqish",
      telegram: "Telegram botga ulash",
      telegramError: "Telegram havolasini olib bo'lmadi. Keyinroq urinib ko'ring.",
      wallet: "Hamyon",
    },
    wallet: {
      title: "Hamyon",
      balance: "Balans",
      priceLine: "Har bir yangi yozuv uchun {price} so'm yechiladi.",
      freeLine: "Hozircha yozuvlar bepul.",
      topupTitle: "Hisobni to'ldirish",
      amountLabel: "Summa (so'm)",
      payme: "Payme orqali to'lash",
      paymeSoon: "Payme orqali to'ldirish tez orada ishga tushadi.",
      adminTopup: "Admin orqali to'ldirish: Telegram botda \"Adminga yozish\" ni bosing.",
      history: "Tarix",
      empty: "Hali amaliyot yo'q.",
      kinds: { TOPUP: "To'ldirildi", CHARGE: "Yechildi", REFUND: "Qaytarildi" },
      errors: { BAD_AMOUNT: "Summa 1 000 dan 10 000 000 so'mgacha bo'lsin.", GENERIC: "Xatolik. Qayta urinib ko'ring." },
    },
    settings: {
      title: "Sozlamalar",
      language: "Ilova tili",
      appearance: "Ko'rinish",
      light: "Kunduzgi",
      dark: "Tungi",
      supportTitle: "Qo'llab-quvvatlash markazi",
      supportText: "Savol va murojaatlar uchun Telegram bot orqali bog'laning.",
      telegramBtn: "Telegram bot",
    },
    notifications: {
      title: "Bildirishnomalar",
      empty: "Hozircha bildirishnoma yo'q",
      emptyHint: "Arizalaringiz holati shu yerda ko'rinadi. Tezkor xabarlar uchun Telegram botga ulaning.",
      guest: "Bildirishnomalarni ko'rish uchun profilga kiring.",
      telegramCta: "Telegram botga ulanish",
      report: {
        PENDING: "Arizangiz admin tekshiruvida",
        PUBLISHED: "Arizangiz tasdiqlandi: telefon bazada xavfli deb ko'rsatilmoqda",
        REJECTED: "Arizangiz rad etildi",
      },
      foundTitle: "Telefoningizni topgan odam bog'lanmoqchi",
    },
    found: {
      title: "Topib olingan telefon",
      intro: "Telefon topib oldingizmi? IMEI raqamini va aloqa ma'lumotingizni qoldiring. Telefon yo'qolgan deb belgilangan bo'lsa, egasiga darhol xabar boradi. Egasining raqami sizga ko'rsatilmaydi.",
      imeiLabel: "Topilgan telefon IMEI raqami",
      imeiHint: "*#06# terib ko'ring yoki telefon qutisi / SIM-lotokdagi raqamni kiriting.",
      nameLabel: "Ismingiz",
      phoneLabel: "Telefon raqamingiz",
      messageLabel: "Xabar (ixtiyoriy)",
      messagePlaceholder: "Masalan: qayerda topdim, qanday qaytarib bersam bo'ladi",
      consent: "Ismim va raqamim telefon egasiga va adminga yuborilishiga roziman.",
      submit: "Egasiga xabar yuborish",
      matchedTitle: "Egasiga xabar yuborildi. Rahmat!",
      matchedText: "Telefon yo'qolgan deb belgilangan. Egasi yoki admin siz bilan tez orada bog'lanadi.",
      unmatchedTitle: "Xabaringiz qabul qilindi",
      unmatchedText: "Bu telefon bazada yo'qolgan deb belgilanmagan. Xabaringiz adminga yuborildi: egasi topilsa, siz bilan bog'lanamiz.",
      another: "Yana bitta xabar",
      errors: {
        INVALID_IMEI: "IMEI noto'g'ri: 15 xonali raqamni tekshiring.",
        INVALID_NAME: "Ismingizni kiriting.",
        INVALID_PHONE: "Telefon raqamingizni to'liq kiriting.",
        CONSENT_REQUIRED: "Davom etish uchun rozilik belgisini qo'ying.",
        RATE_LIMITED: "Juda ko'p urinish. Birozdan so'ng qayta yuboring.",
        GENERIC: "Xabarni yuborib bo'lmadi. Qayta urinib ko'ring.",
      },
    },
    back: "Orqaga",
  },
  ru: {
    tabs: { home: "Главная", check: "Проверка", history: "История", profile: "Профиль" },
    home: {
      heroTitle: "Проверьте статус телефона — будьте в безопасности!",
      heroCta: "Проверить",
      tiles: { register: "Регистрация телефона", registerOther: "Телефон другого человека", lost: "Отметить как утерянный", found: "Найденный телефон" },
      adsLabel: "Реклама",
      recentTitle: "Последние действия",
      seeAll: "Все",
      recentEmpty: "Проверок пока нет. Проверьте свой первый телефон.",
      notifications: "Уведомления",
    },
    history: {
      title: "История",
      total: "Всего: {count}",
      filters: { all: "Все", clean: "Чистые", risky: "Риск / рассрочка" },
      empty: "История пуста",
      emptyCta: "Проверить IMEI",
      clear: "Очистить историю",
      localNote: "История хранится только на этом устройстве.",
    },
    profile: {
      title: "Мой профиль",
      guestTitle: "Войдите в профиль",
      guestText: "Войдите, чтобы сохранить свои телефоны, сообщать о пропаже в одно касание и следить за заявками.",
      loginBtn: "Войти или зарегистрироваться",
      statPhones: "Телефоны",
      statChecks: "Проверки",
      statReports: "Активные заявки",
      myPhones: "Мои телефоны",
      history: "История проверок",
      partnerPanel: "Кабинет магазина",
      installmentPanel: "Панель рассрочки",
      adminPanel: "Админ-панель",
      support: "Поддержка",
      settings: "Настройки",
      privacy: "Политика конфиденциальности",
      logout: "Выйти",
      telegram: "Подключить Telegram-бот",
      telegramError: "Не удалось получить ссылку Telegram. Попробуйте позже.",
      wallet: "Кошелёк",
    },
    wallet: {
      title: "Кошелёк",
      balance: "Баланс",
      priceLine: "За каждую новую запись списывается {price} сум.",
      freeLine: "Пока записи бесплатны.",
      topupTitle: "Пополнить",
      amountLabel: "Сумма (сум)",
      payme: "Оплатить через Payme",
      paymeSoon: "Пополнение через Payme скоро заработает.",
      adminTopup: "Пополнение через администратора: в Telegram-боте нажмите «Написать админу».",
      history: "История",
      empty: "Операций пока нет.",
      kinds: { TOPUP: "Пополнение", CHARGE: "Списание", REFUND: "Возврат" },
      errors: { BAD_AMOUNT: "Сумма от 1 000 до 10 000 000 сум.", GENERIC: "Ошибка. Попробуйте ещё раз." },
    },
    settings: {
      title: "Настройки",
      language: "Язык приложения",
      appearance: "Оформление",
      light: "Светлая",
      dark: "Тёмная",
      supportTitle: "Центр поддержки",
      supportText: "По вопросам и обращениям пишите нашему Telegram-боту.",
      telegramBtn: "Telegram-бот",
    },
    notifications: {
      title: "Уведомления",
      empty: "Пока нет уведомлений",
      emptyHint: "Здесь появится статус ваших заявок. Для мгновенных сообщений подключите Telegram-бот.",
      guest: "Войдите в профиль, чтобы видеть уведомления.",
      telegramCta: "Подключить Telegram-бот",
      report: {
        PENDING: "Ваша заявка на проверке у администратора",
        PUBLISHED: "Заявка одобрена: телефон отмечен в базе как опасный",
        REJECTED: "Ваша заявка отклонена",
      },
      foundTitle: "Нашедший ваш телефон хочет связаться",
    },
    found: {
      title: "Найденный телефон",
      intro: "Нашли телефон? Оставьте его IMEI и свои контакты. Если телефон отмечен как утерянный, владелец сразу получит сообщение. Номер владельца вам не показывается.",
      imeiLabel: "IMEI найденного телефона",
      imeiHint: "Наберите *#06# или введите номер с коробки / лотка SIM.",
      nameLabel: "Ваше имя",
      phoneLabel: "Ваш номер телефона",
      messageLabel: "Сообщение (необязательно)",
      messagePlaceholder: "Например: где нашли, как можно вернуть",
      consent: "Я согласен, чтобы моё имя и номер были переданы владельцу телефона и администратору.",
      submit: "Сообщить владельцу",
      matchedTitle: "Сообщение отправлено владельцу. Спасибо!",
      matchedText: "Телефон отмечен как утерянный. Владелец или администратор скоро свяжется с вами.",
      unmatchedTitle: "Сообщение принято",
      unmatchedText: "Этот телефон не отмечен в базе как утерянный. Сообщение передано администратору: если владелец найдётся, мы с вами свяжемся.",
      another: "Ещё одно сообщение",
      errors: {
        INVALID_IMEI: "Неверный IMEI: проверьте 15 цифр.",
        INVALID_NAME: "Введите ваше имя.",
        INVALID_PHONE: "Введите полный номер телефона.",
        CONSENT_REQUIRED: "Отметьте согласие, чтобы продолжить.",
        RATE_LIMITED: "Слишком много попыток. Повторите позже.",
        GENERIC: "Не удалось отправить. Попробуйте ещё раз.",
      },
    },
    back: "Назад",
  },
  en: {
    tabs: { home: "Home", check: "Check", history: "History", profile: "Profile" },
    home: {
      heroTitle: "Check a phone's status — stay safe!",
      heroCta: "Check now",
      tiles: { register: "Register a phone", registerOther: "Register another person's phone", lost: "Mark as lost", found: "Found a phone" },
      adsLabel: "Ads",
      recentTitle: "Recent activity",
      seeAll: "See all",
      recentEmpty: "No checks yet. Check your first phone.",
      notifications: "Notifications",
    },
    history: {
      title: "History",
      total: "Total: {count}",
      filters: { all: "All", clean: "Clean", risky: "Risky / installment" },
      empty: "History is empty",
      emptyCta: "Check IMEI",
      clear: "Clear history",
      localNote: "History is kept on this device only.",
    },
    profile: {
      title: "My profile",
      guestTitle: "Sign in to your profile",
      guestText: "Sign in to save your phones, report a loss in one tap and follow your reports.",
      loginBtn: "Sign in or register",
      statPhones: "Phones",
      statChecks: "Checks",
      statReports: "Open reports",
      myPhones: "My phones",
      history: "Check history",
      partnerPanel: "Store cabinet",
      installmentPanel: "Installment panel",
      adminPanel: "Admin panel",
      support: "Support",
      settings: "Settings",
      privacy: "Privacy policy",
      logout: "Log out",
      telegram: "Connect the Telegram bot",
      telegramError: "Couldn't get the Telegram link. Try again later.",
      wallet: "Wallet",
    },
    wallet: {
      title: "Wallet",
      balance: "Balance",
      priceLine: "Each new record costs {price} so'm.",
      freeLine: "Records are free for now.",
      topupTitle: "Top up",
      amountLabel: "Amount (so'm)",
      payme: "Pay with Payme",
      paymeSoon: "Top-up with Payme is coming soon.",
      adminTopup: "Top up through an admin: tap \"Write to admin\" in the Telegram bot.",
      history: "History",
      empty: "No transactions yet.",
      kinds: { TOPUP: "Top-up", CHARGE: "Charge", REFUND: "Refund" },
      errors: { BAD_AMOUNT: "Amount must be 1,000 to 10,000,000 so'm.", GENERIC: "Something went wrong. Try again." },
    },
    settings: {
      title: "Settings",
      language: "App language",
      appearance: "Appearance",
      light: "Light",
      dark: "Dark",
      supportTitle: "Support centre",
      supportText: "For questions and requests, message our Telegram bot.",
      telegramBtn: "Telegram bot",
    },
    notifications: {
      title: "Notifications",
      empty: "No notifications yet",
      emptyHint: "Your reports' status will show here. Connect the Telegram bot for instant alerts.",
      guest: "Sign in to see your notifications.",
      telegramCta: "Connect the Telegram bot",
      report: {
        PENDING: "Your report is being reviewed by an admin",
        PUBLISHED: "Report approved: the phone is now flagged as dangerous",
        REJECTED: "Your report was rejected",
      },
      foundTitle: "Someone who found your phone wants to reach you",
    },
    found: {
      title: "Found a phone",
      intro: "Found a phone? Leave its IMEI and your contact. If the phone is marked as lost, its owner is told right away. The owner's number is not shown to you.",
      imeiLabel: "IMEI of the phone you found",
      imeiHint: "Dial *#06# or enter the number from the box / SIM tray.",
      nameLabel: "Your name",
      phoneLabel: "Your phone number",
      messageLabel: "Message (optional)",
      messagePlaceholder: "For example: where you found it, how to return it",
      consent: "I agree that my name and number are sent to the phone's owner and the admin.",
      submit: "Tell the owner",
      matchedTitle: "The owner has been told. Thank you!",
      matchedText: "The phone is marked as lost. The owner or an admin will contact you soon.",
      unmatchedTitle: "Message received",
      unmatchedText: "This phone is not marked as lost in the database. Your message went to the admin: if the owner turns up, we will contact you.",
      another: "Send another",
      errors: {
        INVALID_IMEI: "Invalid IMEI: check the 15 digits.",
        INVALID_NAME: "Enter your name.",
        INVALID_PHONE: "Enter your full phone number.",
        CONSENT_REQUIRED: "Tick the consent box to continue.",
        RATE_LIMITED: "Too many attempts. Try again later.",
        GENERIC: "Couldn't send. Please try again.",
      },
    },
    back: "Back",
  },
};
