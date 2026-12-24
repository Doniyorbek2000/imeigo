/** Strings for the installed-app screens (home, history, profile, settings). The Cyrillic copy is derived from uz. */
export interface AppStrings {
  tabs: { home: string; check: string; history: string; profile: string };
  home: {
    heroTitle: string;
    heroCta: string;
    tiles: { register: string; registerOther: string; lost: string; found: string };
    /** One line under each tile title. */
    tileHints: { register: string; registerOther: string; lost: string; found: string };
    /** Three short words on the default hero. */
    heroChips: [string, string, string];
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
    subtitle: string;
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
    /** Balance on the profile card, e.g. "12 000 so'm". */
    walletAmount: string;
  };
  lost: {
    title: string;
    intro: string;
    storeTitle: string;
    storeIntro: string;
    phoneLabel: string;
    sendBtn: string;
    codeSent: string;
    codeLabel: string;
    verifyBtn: string;
    otherNumber: string;
    pickTitle: string;
    active: string;
    stolen: string;
    lost: string;
    markStolen: string;
    markLost: string;
    markFound: string;
    done: { STOLEN: string; LOST: string; FOUND: string };
    pending: string;
    holder: string;
    noNumberTitle: string;
    noNumberText: string;
    writeAdmin: string;
    writeReport: string;
    errors: Record<"INVALID_PHONE" | "NO_PHONES" | "NO_BACKUP_PHONE" | "CODE_COOLDOWN" | "CODE_LIMIT" | "SMS_FAILED" | "INVALID_CODE" | "EXPIRED" | "RATE_LIMITED" | "STORE_ONLY" | "GENERIC", string>;
  };
  wallet: {
    title: string;
    balance: string;
    priceLine: string;
    freeLine: string;
    topupTitle: string;
    amountLabel: string;
    method: string;
    paymeHint: string;
    clickHint: string;
    testMode: string;
    payBtn: string;
    limits: string;
    recordsLeft: string;
    secure: string;
    onlineSoon: string;
    adminTitle: string;
    adminHint: string;
    adminNote: string;
    checking: string;
    received: string;
    notYet: string;
    retry: string;
    /** App Store build: top-up through Apple In-App Purchase (App Review 3.1.1). */
    apple: { title: string; hint: string; credit: string; credited: string; failed: string; unavailable: string; note: string };
    history: string;
    empty: string;
    kinds: { TOPUP: string; CHARGE: string; REFUND: string; BONUS: string };
    promo: {
      banner: string;
      codePending: string;
      codeTitle: string;
      codePlaceholder: string;
      codeBtn: string;
      codeAmount: string;
      codePercent: string;
      codeErrors: { NOT_FOUND: string; EXPIRED: string; USED_UP: string; ALREADY_USED: string; NOT_FOR_YOU: string; GENERIC: string };
    };
    errors: { BAD_AMOUNT: string; PROVIDER_UNAVAILABLE: string; GENERIC: string };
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
    ownerTitle: string;
    ownerHint: string;
    extraPhone: string;
    call: string;
    checking: string;
    messageLabel: string;
    messagePlaceholder: string;
    submit: string;
    matchedTitle: string;
    matchedText: string;
    unmatchedTitle: string;
    unmatchedText: string;
    another: string;
    errors: Record<"INVALID_IMEI" | "RATE_LIMITED" | "GENERIC", string>;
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
      tileHints: {
        register: "Telefoningizni IMEGO'da ro'yxatdan o'tkazing",
        registerOther: "Boshqa telefon ma'lumotini qo'shing",
        lost: "Telefoningizni yo'qotgan bo'lsangiz, belgilang",
        found: "Topilgan telefon haqida ma'lumot bering",
      },
      heroChips: ["IMEI", "Himoya", "Ishonch"],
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
      subtitle: "Shaxsiy ma'lumotlaringiz",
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
      walletAmount: "{amount} so'm",
    },
    lost: {
      title: "Yo'qolgan yoki o'g'irlangan",
      intro: "Telefonga biriktirilgan raqamlardan birini kiriting: hisob raqamingiz, egasining raqami yoki ikkinchi SIM. SMS-kod ikkinchi SIM raqamiga keladi (telefon ichidagi SIM o'g'rida bo'lishi mumkin): kodni kiritib ariza yuborasiz yoki uni yopasiz.",
      storeTitle: "Mijoz telefoni holati",
      storeIntro: "Mijozning IMEI ga biriktirilgan raqamini kiriting. Kod mijozga SMS bo'lib boradi: undan kodni so'rab, shu yerga kiriting.",
      phoneLabel: "Telefon raqami",
      sendBtn: "Kod yuborish",
      codeSent: "{masked} raqamiga 4 xonali kod yuborildi. U 5 daqiqa amal qiladi.",
      codeLabel: "SMS-kod",
      verifyBtn: "Tasdiqlash",
      otherNumber: "Boshqa raqam",
      pickTitle: "Telefonni tanlang va holatini belgilang",
      active: "Faol",
      stolen: "O'g'irlangan",
      lost: "Yo'qolgan",
      markStolen: "O'g'irlandi",
      markLost: "Yo'qoldi",
      markFound: "Topildi",
      done: {
        STOLEN: "Ariza yuborildi: o'g'irlangan. Administrator tasdiqlagach, uni tekshirgan har kim ogohlantiriladi.",
        LOST: "Ariza yuborildi: yo'qolgan. Administrator tasdiqlagach, uni tekshirgan har kim ogohlantiriladi.",
        FOUND: "Ariza yopildi, telefon yana faol.",
      },
      pending: "tekshiruvda",
      holder: "Egasi: {name}",
      noNumberTitle: "Raqam yo'qmi yoki ikkilanyapsizmi?",
      noNumberText: "Adminga Telegram orqali yozing: u telefonni IMEI bo'yicha topib holatini o'zgartiradi. Yoki ariza qoldiring.",
      writeAdmin: "Adminga yozish",
      writeReport: "Ariza yozish",
      errors: {
        INVALID_PHONE: "Raqamni +998 bilan to'liq kiriting.",
        NO_PHONES: "Bu raqamga biriktirilgan telefon topilmadi. Boshqa raqamni kiriting yoki adminga yozing.",
        NO_BACKUP_PHONE: "Bu telefonga ikkinchi SIM raqami kiritilmagan, shuning uchun kod yuborilmaydi: telefon ichidagi SIM o'g'rida bo'lishi mumkin. Adminga yozing yoki ariza qoldiring.",
        CODE_COOLDOWN: "Kod hozirgina yuborildi. 1 daqiqadan so'ng qayta urinib ko'ring.",
        CODE_LIMIT: "Bu raqamga bir soatda juda ko'p kod yuborildi. Keyinroq urinib ko'ring.",
        SMS_FAILED: "SMS yuborib bo'lmadi. Birozdan so'ng urinib ko'ring.",
        INVALID_CODE: "Kod noto'g'ri yoki eskirgan.",
        EXPIRED: "Tasdiqlash muddati tugadi. Qaytadan boshlang.",
        RATE_LIMITED: "Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring.",
        STORE_ONLY: "Bu bo'lim tasdiqlangan do'kon hisobi uchun.",
        GENERIC: "Xatolik. Qayta urinib ko'ring.",
      },
    },
    wallet: {
      title: "Hamyon",
      balance: "Balans",
      priceLine: "Har bir yangi yozuv uchun {price} so'm yechiladi.",
      freeLine: "Hozircha yozuvlar bepul.",
      topupTitle: "Hisobni to'ldirish",
      amountLabel: "Summa (so'm)",
      method: "To'lov usuli",
      paymeHint: "Uzcard, Humo · Payme ilovasi",
      clickHint: "Uzcard, Humo, Visa, Mastercard",
      testMode: "sinov",
      payBtn: "{amount} so'm to'lash",
      limits: "1 000 dan 10 000 000 so'mgacha",
      recordsLeft: "≈ {n} ta yozuvga yetadi",
      secure: "To'lov Payme yoki Click sahifasida bo'ladi: karta ma'lumotlari bizga kelmaydi.",
      onlineSoon: "Onlayn to'lov tez orada ishga tushadi.",
      adminTitle: "Admin orqali",
      adminHint: "Naqd yoki karta o'tkazmasi · Telegram",
      adminNote: "Adminga yozing va hisobingizdagi telefon raqamini yuboring: to'lovdan so'ng admin hamyonni to'ldiradi.",
      checking: "To'lov tekshirilmoqda… Balans bir necha soniyada yangilanadi.",
      received: "To'lov qabul qilindi. Rahmat!",
      retry: "Qayta urinish",
      apple: {
        title: "Hamyonni to'ldirish",
        hint: "To'lov App Store orqali, Apple ID'ingizdagi karta bilan.",
        credit: "+{amount} so'm",
        credited: "Hamyonga {amount} so'm qo'shildi. Rahmat!",
        failed: "To'lov hamyonga yozilmadi. Ilovani qayta oching: xarid yo'qolmaydi, qayta tekshiriladi.",
        unavailable: "App Store hozir javob bermayapti. Birozdan keyin qayta urinib ko'ring.",
        note: "Hamyondagi pul muddatsiz saqlanadi va faqat shu hisobda ishlatiladi.",
      },
      notYet: "To'lov hali kelmadi. Pul yechilgan bo'lsa, bir necha daqiqadan so'ng sahifani yangilang yoki adminga yozing.",
      history: "Tarix",
      empty: "Hali amaliyot yo'q.",
      kinds: { TOPUP: "To'ldirildi", CHARGE: "Yechildi", REFUND: "Qaytarildi", BONUS: "Aksiya bonusi" },
      promo: {
        banner: "Aksiya! Har bir to'ldirishga +{p}% bonus",
        codePending: "Promokod: keyingi to'ldirishga yana +{p}%",
        codeTitle: "Promokod",
        codePlaceholder: "Promokodni kiriting",
        codeBtn: "Qo'llash",
        codeAmount: "Promokod qabul qilindi: hamyonga +{v} so'm qo'shildi",
        codePercent: "Promokod qabul qilindi: keyingi to'ldirishga +{v}% bonus",
        codeErrors: {
          NOT_FOUND: "Bunday promokod yo'q yoki o'chirilgan",
          EXPIRED: "Promokod muddati tugagan",
          USED_UP: "Promokod tugagan",
          ALREADY_USED: "Siz bu promokoddan foydalangansiz",
          NOT_FOR_YOU: "Bu promokod sizning hisobingiz uchun emas",
          GENERIC: "Promokodni tekshirib bo'lmadi. Qayta urinib ko'ring.",
        },
      },
      errors: {
        BAD_AMOUNT: "Summa 1 000 dan 10 000 000 so'mgacha bo'lsin.",
        PROVIDER_UNAVAILABLE: "Bu to'lov usuli hozir ishlamayapti. Boshqasini tanlang.",
        GENERIC: "Xatolik. Qayta urinib ko'ring.",
      },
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
      intro: "Telefon topib oldingizmi? IMEI raqamini kiriting. Egasi uni yo'qolgan deb belgilagan bo'lsa, egasining ismi va raqami shu yerda chiqadi: qo'ng'iroq qilib, telefonni qaytaring.",
      imeiLabel: "Topilgan telefon IMEI raqami",
      imeiHint: "*#06# terib ko'ring yoki telefon qutisi / SIM-lotokdagi raqamni kiriting.",
      ownerTitle: "Telefon egasi",
      ownerHint: "Egasi bu telefonni yo'qolgan yoki o'g'irlangan deb belgilagan. Qo'ng'iroq qilib, telefonni qaytaring.",
      extraPhone: "Egasining raqamlari",
      call: "Qo'ng'iroq qilish",
      checking: "Bazadan qidirilmoqda…",
      messageLabel: "Xabar (ixtiyoriy)",
      messagePlaceholder: "Masalan: qayerda topdim, qanday qaytarib bersam bo'ladi",
      submit: "Egasini aniqlash",
      matchedTitle: "Egasiga xabar yuborildi. Rahmat!",
      matchedText: "Telefon yo'qolgan yoki o'g'irlangan deb belgilangan. Egasiga xabar yetkazildi.",
      unmatchedTitle: "Xabaringiz qabul qilindi",
      unmatchedText: "Bu telefon bazada yo'qolgan deb belgilanmagan. Xabaringiz adminga yuborildi.",
      another: "Yana bitta xabar",
      errors: {
        INVALID_IMEI: "IMEI noto'g'ri: 15 xonali raqamni tekshiring.",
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
      tileHints: {
        register: "Зарегистрируйте свой телефон в IMEGO",
        registerOther: "Добавьте данные другого телефона",
        lost: "Потеряли телефон? Отметьте его",
        found: "Сообщите о найденном телефоне",
      },
      heroChips: ["IMEI", "Защита", "Доверие"],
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
      subtitle: "Ваши личные данные",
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
      walletAmount: "{amount} сум",
    },
    lost: {
      title: "Потерян или украден",
      intro: "Введите один из номеров, привязанных к телефону: номер аккаунта, номер владельца или второй SIM. SMS-код придёт на второй SIM (SIM в самом телефоне может быть у вора) — после ввода вы отправите заявку или закроете её.",
      storeTitle: "Статус телефона клиента",
      storeIntro: "Введите номер клиента, привязанный к IMEI. Код придёт клиенту по SMS: попросите его продиктовать код и введите здесь.",
      phoneLabel: "Номер телефона",
      sendBtn: "Отправить код",
      codeSent: "Код из 4 цифр отправлен на {masked}. Он действует 5 минут.",
      codeLabel: "SMS-код",
      verifyBtn: "Подтвердить",
      otherNumber: "Другой номер",
      pickTitle: "Выберите телефон и отметьте статус",
      active: "Активен",
      stolen: "Украден",
      lost: "Потерян",
      markStolen: "Украден",
      markLost: "Потерян",
      markFound: "Найден",
      done: {
        STOLEN: "Заявка отправлена: украден. После одобрения администратором каждый, кто проверит его, получит предупреждение.",
        LOST: "Заявка отправлена: потерян. После одобрения администратором каждый, кто проверит его, получит предупреждение.",
        FOUND: "Заявка закрыта, телефон снова активен.",
      },
      pending: "на проверке",
      holder: "Владелец: {name}",
      noNumberTitle: "Нет номера или не уверены?",
      noNumberText: "Напишите администратору в Telegram: он найдёт телефон по IMEI и изменит статус. Или оставьте заявку.",
      writeAdmin: "Написать админу",
      writeReport: "Оставить заявку",
      errors: {
        INVALID_PHONE: "Введите полный номер с +998.",
        NO_PHONES: "К этому номеру не привязан ни один телефон. Введите другой номер или напишите админу.",
        NO_BACKUP_PHONE: "У этого телефона не указан номер второй SIM, поэтому код не отправляется: SIM в самом телефоне может быть у вора. Напишите админу или оставьте заявку.",
        CODE_COOLDOWN: "Код только что отправлен. Повторите через минуту.",
        CODE_LIMIT: "На этот номер отправлено слишком много кодов за час. Попробуйте позже.",
        SMS_FAILED: "Не удалось отправить SMS. Попробуйте чуть позже.",
        INVALID_CODE: "Неверный или устаревший код.",
        EXPIRED: "Время подтверждения истекло. Начните заново.",
        RATE_LIMITED: "Слишком много попыток. Попробуйте чуть позже.",
        STORE_ONLY: "Этот раздел для подтверждённого магазина.",
        GENERIC: "Ошибка. Попробуйте ещё раз.",
      },
    },
    wallet: {
      title: "Кошелёк",
      balance: "Баланс",
      priceLine: "За каждую новую запись списывается {price} сум.",
      freeLine: "Пока записи бесплатны.",
      topupTitle: "Пополнить",
      amountLabel: "Сумма (сум)",
      method: "Способ оплаты",
      paymeHint: "Uzcard, Humo · приложение Payme",
      clickHint: "Uzcard, Humo, Visa, Mastercard",
      testMode: "тест",
      payBtn: "Оплатить {amount} сум",
      limits: "от 1 000 до 10 000 000 сум",
      recordsLeft: "≈ хватит на {n} записей",
      secure: "Оплата проходит на странице Payme или Click: данные карты к нам не попадают.",
      onlineSoon: "Онлайн-оплата скоро заработает.",
      adminTitle: "Через администратора",
      adminHint: "Наличные или перевод на карту · Telegram",
      adminNote: "Напишите админу и отправьте номер телефона вашего аккаунта: после оплаты админ пополнит кошелёк.",
      checking: "Проверяем оплату… Баланс обновится через несколько секунд.",
      received: "Оплата получена. Спасибо!",
      retry: "Повторить",
      apple: {
        title: "Пополнить кошелёк",
        hint: "Оплата через App Store картой вашего Apple ID.",
        credit: "+{amount} сум",
        credited: "В кошелёк зачислено {amount} сум. Спасибо!",
        failed: "Платёж не зачислен. Откройте приложение заново: покупка не потеряется и будет проверена снова.",
        unavailable: "App Store сейчас не отвечает. Попробуйте чуть позже.",
        note: "Деньги в кошельке хранятся бессрочно и используются только в этом аккаунте.",
      },
      notYet: "Оплата ещё не поступила. Если деньги списаны, обновите страницу через пару минут или напишите админу.",
      history: "История",
      empty: "Операций пока нет.",
      kinds: { TOPUP: "Пополнение", CHARGE: "Списание", REFUND: "Возврат", BONUS: "Бонус акции" },
      promo: {
        banner: "Акция! +{p}% бонус к каждому пополнению",
        codePending: "Промокод: ещё +{p}% к следующему пополнению",
        codeTitle: "Промокод",
        codePlaceholder: "Введите промокод",
        codeBtn: "Применить",
        codeAmount: "Промокод принят: на кошелёк зачислено +{v} сум",
        codePercent: "Промокод принят: +{v}% бонус к следующему пополнению",
        codeErrors: {
          NOT_FOUND: "Такого промокода нет или он отключён",
          EXPIRED: "Срок промокода истёк",
          USED_UP: "Промокод закончился",
          ALREADY_USED: "Вы уже использовали этот промокод",
          NOT_FOR_YOU: "Этот промокод не для вашего аккаунта",
          GENERIC: "Не удалось проверить промокод. Попробуйте ещё раз.",
        },
      },
      errors: {
        BAD_AMOUNT: "Сумма от 1 000 до 10 000 000 сум.",
        PROVIDER_UNAVAILABLE: "Этот способ оплаты сейчас недоступен. Выберите другой.",
        GENERIC: "Ошибка. Попробуйте ещё раз.",
      },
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
      intro: "Нашли телефон? Введите его IMEI. Если владелец отметил его как утерянный, здесь появятся имя и номер владельца: позвоните и верните телефон.",
      imeiLabel: "IMEI найденного телефона",
      imeiHint: "Наберите *#06# или введите номер с коробки / лотка SIM.",
      ownerTitle: "Владелец телефона",
      ownerHint: "Владелец отметил этот телефон как утерянный или украденный. Позвоните и верните телефон.",
      extraPhone: "Номера владельца",
      call: "Позвонить",
      checking: "Ищем в базе…",
      messageLabel: "Сообщение (необязательно)",
      messagePlaceholder: "Например: где нашли, как можно вернуть",
      submit: "Найти владельца",
      matchedTitle: "Сообщение отправлено владельцу. Спасибо!",
      matchedText: "Телефон отмечен как утерянный или украденный. Владелец получил сообщение.",
      unmatchedTitle: "Сообщение принято",
      unmatchedText: "Этот телефон не отмечен в базе как утерянный. Сообщение передано администратору.",
      another: "Ещё одно сообщение",
      errors: {
        INVALID_IMEI: "Неверный IMEI: проверьте 15 цифр.",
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
      tileHints: {
        register: "Register your phone in IMEGO",
        registerOther: "Add another phone's details",
        lost: "Lost your phone? Mark it here",
        found: "Report a phone you found",
      },
      heroChips: ["IMEI", "Protection", "Trust"],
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
      subtitle: "Your personal details",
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
      walletAmount: "{amount} UZS",
    },
    lost: {
      title: "Lost or stolen",
      intro: "Enter one of the numbers linked to the phone: your account number, the holder's number or the second SIM. The SMS code goes to the second SIM (the SIM inside the phone may be with the thief); type it in to file a report or close it.",
      storeTitle: "Customer's phone status",
      storeIntro: "Enter the customer's number linked to the IMEI. The code goes to the customer by SMS: ask them for it and type it here.",
      phoneLabel: "Phone number",
      sendBtn: "Send code",
      codeSent: "A 4-digit code was sent to {masked}. It is valid for 5 minutes.",
      codeLabel: "SMS code",
      verifyBtn: "Confirm",
      otherNumber: "Another number",
      pickTitle: "Choose the phone and set its status",
      active: "Active",
      stolen: "Stolen",
      lost: "Lost",
      markStolen: "Stolen",
      markLost: "Lost",
      markFound: "Found",
      done: {
        STOLEN: "Report sent: stolen. Once an admin approves it, anyone who checks the phone will be warned.",
        LOST: "Report sent: lost. Once an admin approves it, anyone who checks the phone will be warned.",
        FOUND: "Report closed, the phone is active again.",
      },
      pending: "under review",
      holder: "Holder: {name}",
      noNumberTitle: "No number, or not sure?",
      noNumberText: "Write to an admin on Telegram: they find the phone by IMEI and change its status. Or file a report.",
      writeAdmin: "Write to admin",
      writeReport: "File a report",
      errors: {
        INVALID_PHONE: "Enter the full number with +998.",
        NO_PHONES: "No phone is linked to this number. Try another number or write to an admin.",
        NO_BACKUP_PHONE: "This phone has no second SIM number, so no code is sent: the SIM inside the phone may be with the thief. Write to an admin or leave a report.",
        CODE_COOLDOWN: "A code was just sent. Try again in a minute.",
        CODE_LIMIT: "Too many codes to this number this hour. Try later.",
        SMS_FAILED: "Could not send the SMS. Try again shortly.",
        INVALID_CODE: "Wrong or expired code.",
        EXPIRED: "Confirmation expired. Start again.",
        RATE_LIMITED: "Too many attempts. Try again shortly.",
        STORE_ONLY: "This section is for a verified store account.",
        GENERIC: "Something went wrong. Try again.",
      },
    },
    wallet: {
      title: "Wallet",
      balance: "Balance",
      priceLine: "Each new record costs {price} so'm.",
      freeLine: "Records are free for now.",
      topupTitle: "Top up",
      amountLabel: "Amount (so'm)",
      method: "Payment method",
      paymeHint: "Uzcard, Humo · Payme app",
      clickHint: "Uzcard, Humo, Visa, Mastercard",
      testMode: "test",
      payBtn: "Pay {amount} so'm",
      limits: "1,000 to 10,000,000 so'm",
      recordsLeft: "≈ enough for {n} records",
      secure: "You pay on the Payme or Click page: your card details never reach us.",
      onlineSoon: "Online payment is coming soon.",
      adminTitle: "Through the admin",
      adminHint: "Cash or card transfer · Telegram",
      adminNote: "Write to the admin and send your account's phone number: after payment the admin tops up the wallet.",
      checking: "Checking the payment… The balance updates in a few seconds.",
      received: "Payment received. Thank you!",
      retry: "Try again",
      apple: {
        title: "Top up the wallet",
        hint: "Paid through the App Store with your Apple ID card.",
        credit: "+{amount} so'm",
        credited: "{amount} so'm added to the wallet. Thank you!",
        failed: "The payment did not reach the wallet. Reopen the app: the purchase is not lost and will be checked again.",
        unavailable: "The App Store is not answering now. Try again a bit later.",
        note: "Wallet money never expires and is used only in this account.",
      },
      notYet: "The payment has not arrived yet. If money was taken, refresh in a few minutes or write to the admin.",
      history: "History",
      empty: "No transactions yet.",
      kinds: { TOPUP: "Top-up", CHARGE: "Charge", REFUND: "Refund", BONUS: "Promo bonus" },
      promo: {
        banner: "Promo! +{p}% bonus on every top-up",
        codePending: "Promo code: another +{p}% on your next top-up",
        codeTitle: "Promo code",
        codePlaceholder: "Enter a promo code",
        codeBtn: "Apply",
        codeAmount: "Promo code accepted: +{v} so'm added to your wallet",
        codePercent: "Promo code accepted: +{v}% bonus on your next top-up",
        codeErrors: {
          NOT_FOUND: "No such promo code, or it is switched off",
          EXPIRED: "This promo code has expired",
          USED_UP: "This promo code has run out",
          ALREADY_USED: "You have already used this promo code",
          NOT_FOR_YOU: "This promo code is not for your account",
          GENERIC: "Could not check the promo code. Please try again.",
        },
      },
      errors: {
        BAD_AMOUNT: "Amount must be 1,000 to 10,000,000 so'm.",
        PROVIDER_UNAVAILABLE: "This payment method is unavailable right now. Choose another.",
        GENERIC: "Something went wrong. Try again.",
      },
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
      intro: "Found a phone? Enter its IMEI. If the owner marked it as lost, the owner's name and number appear here: call them and give the phone back.",
      imeiLabel: "IMEI of the phone you found",
      imeiHint: "Dial *#06# or enter the number from the box / SIM tray.",
      ownerTitle: "Phone owner",
      ownerHint: "The owner marked this phone as lost or stolen. Call them and give it back.",
      extraPhone: "Owner's numbers",
      call: "Call",
      checking: "Searching the database…",
      messageLabel: "Message (optional)",
      messagePlaceholder: "For example: where you found it, how to return it",
      submit: "Find the owner",
      matchedTitle: "The owner has been told. Thank you!",
      matchedText: "The phone is marked as lost or stolen. The owner got your message.",
      unmatchedTitle: "Message received",
      unmatchedText: "This phone is not marked as lost in the database. Your message went to the admin.",
      another: "Send another",
      errors: {
        INVALID_IMEI: "Invalid IMEI: check the 15 digits.",
        RATE_LIMITED: "Too many attempts. Try again later.",
        GENERIC: "Couldn't send. Please try again.",
      },
    },
    back: "Back",
  },
};
