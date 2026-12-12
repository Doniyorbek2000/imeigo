/** Strings for the installed-app screens (home, history, profile, settings). The Cyrillic copy is derived from uz. */
export interface AppStrings {
  tabs: { home: string; check: string; history: string; profile: string };
  home: {
    heroTitle: string;
    heroCta: string;
    tiles: { check: string; register: string; store: string; lost: string };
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
  };
  back: string;
}

export const APP_STRINGS: Record<"uz" | "ru" | "en", AppStrings> = {
  uz: {
    tabs: { home: "Bosh sahifa", check: "Tekshirish", history: "Tarix", profile: "Profil" },
    home: {
      heroTitle: "Telefon holatini tekshiring — xavfsiz bo'ling!",
      heroCta: "Tekshirish",
      tiles: { check: "IMEI tekshirish", register: "Ro'yxatdan o'tkazish", store: "Do'kon kabineti", lost: "Yo'qolgan deb belgilash" },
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
    },
    back: "Orqaga",
  },
  ru: {
    tabs: { home: "Главная", check: "Проверка", history: "История", profile: "Профиль" },
    home: {
      heroTitle: "Проверьте статус телефона — будьте в безопасности!",
      heroCta: "Проверить",
      tiles: { check: "Проверка IMEI", register: "Регистрация телефона", store: "Кабинет магазина", lost: "Отметить как утерянный" },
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
    },
    back: "Назад",
  },
  en: {
    tabs: { home: "Home", check: "Check", history: "History", profile: "Profile" },
    home: {
      heroTitle: "Check a phone's status — stay safe!",
      heroCta: "Check now",
      tiles: { check: "Check IMEI", register: "Register a phone", store: "Store account", lost: "Mark as lost" },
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
    },
    back: "Back",
  },
};
