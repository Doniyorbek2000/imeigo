export interface TacDeviceInfo {
  tac: string;
  brand: string;
  model: string;
  releaseYear?: number;
  network?: string;
  os: "iOS" | "Android" | "Other";
  mdmRiskNote?: string;
  recognized: boolean;
}

const TAC_DATABASE: Record<string, Omit<TacDeviceInfo, "tac" | "recognized">> = {
  // Apple iPhone models popular in Uzbekistan
  "35391210": { brand: "Apple", model: "iPhone 13 Pro", releaseYear: 2021, network: "5G / LTE", os: "iOS", mdmRiskNote: "Apple Configurator / MDM va iCloud Activation Lock tekshiruvi tavsiya etiladi." },
  "35482911": { brand: "Apple", model: "iPhone 14 Pro Max", releaseYear: 2022, network: "5G / LTE", os: "iOS", mdmRiskNote: "iCloud Find My va carrier/SIM lock holatini tekshiring." },
  "35614582": { brand: "Apple", model: "iPhone 15 Pro", releaseYear: 2023, network: "5G / eSIM", os: "iOS", mdmRiskNote: "MDM (Device Management) va UzIMEI ro'yxatini tekshiring." },
  "35891244": { brand: "Apple", model: "iPhone 15 Pro Max", releaseYear: 2023, network: "5G / eSIM", os: "iOS", mdmRiskNote: "Nasiya va korporativ MDM profillari eng ko'p uchraydigan model." },
  "35940155": { brand: "Apple", model: "iPhone 16 Pro", releaseYear: 2024, network: "5G / eSIM", os: "iOS", mdmRiskNote: "Yangi avlod iPhone: eSIM, UzIMEI va nasiya shartnomasi tekshiruvi muhim." },
  "35720109": { brand: "Apple", model: "iPhone 12", releaseYear: 2020, network: "5G / LTE", os: "iOS" },

  // Samsung Galaxy models popular in Uzbekistan
  "35267890": { brand: "Samsung", model: "Galaxy S24 Ultra", releaseYear: 2024, network: "5G / Dual SIM", os: "Android", mdmRiskNote: "Knox Guard (KG State) va Samsung Account lock tekshirilishi shart." },
  "35510294": { brand: "Samsung", model: "Galaxy S23 Ultra", releaseYear: 2023, network: "5G / Dual SIM", os: "Android", mdmRiskNote: "Download Mode / Knox Guard (KG Locked) holatini tekshiring." },
  "35847120": { brand: "Samsung", model: "Galaxy A55 5G", releaseYear: 2024, network: "5G / Dual SIM", os: "Android", mdmRiskNote: "Do'kon nasiyasi (Knox Configure / PayJoy) bor-yo'qligini tekshiring." },
  "35449821": { brand: "Samsung", model: "Galaxy A35 5G", releaseYear: 2024, network: "5G / Dual SIM", os: "Android" },
  "35693012": { brand: "Samsung", model: "Galaxy A15", releaseYear: 2023, network: "4G / Dual SIM", os: "Android" },

  // Xiaomi / Redmi / POCO
  "86420106": { brand: "Xiaomi", model: "Redmi Note 13 Pro 5G", releaseYear: 2024, network: "5G / Dual SIM", os: "Android", mdmRiskNote: "Mi Account (Find Device) va PayJoy/nasiya ilovalarini tekshiring." },
  "86789205": { brand: "Xiaomi", model: "Redmi Note 13", releaseYear: 2024, network: "4G / Dual SIM", os: "Android" },
  "86192307": { brand: "Xiaomi", model: "Xiaomi 14", releaseYear: 2024, network: "5G / Dual SIM", os: "Android", mdmRiskNote: "Bootloader va Mi Account bog'lanishini tekshiring." },
  "86554106": { brand: "POCO", model: "POCO X6 Pro 5G", releaseYear: 2024, network: "5G / Dual SIM", os: "Android" },
  "86901204": { brand: "Xiaomi", model: "Redmi 13C", releaseYear: 2023, network: "4G / Dual SIM", os: "Android" },

  // Honor & Vivo
  "86314507": { brand: "Honor", model: "Honor X9b 5G", releaseYear: 2023, network: "5G / Dual SIM", os: "Android", mdmRiskNote: "Honor ID va do'kon nasiya nazorati (MDM) tekshiruvi tavsiya etiladi." },
  "86623408": { brand: "Honor", model: "Honor 200 Pro", releaseYear: 2024, network: "5G / Dual SIM", os: "Android" },
  "86240906": { brand: "Vivo", model: "Vivo V30 5G", releaseYear: 2024, network: "5G / Dual SIM", os: "Android" },
  "86811205": { brand: "Vivo", model: "Vivo Y28", releaseYear: 2024, network: "4G / Dual SIM", os: "Android" },

  // Tecno / Infinix
  "35991820": { brand: "Tecno", model: "Tecno Camon 30", releaseYear: 2024, network: "4G / Dual SIM", os: "Android" },
  "35772130": { brand: "Infinix", model: "Infinix Note 40 Pro", releaseYear: 2024, network: "4G / Dual SIM", os: "Android" },
};

const PREFIX_BRAND_HINTS: Array<{ prefix: string; brand: string; os: "iOS" | "Android" | "Other" }> = [
  { prefix: "3539", brand: "Apple", os: "iOS" },
  { prefix: "3548", brand: "Apple", os: "iOS" },
  { prefix: "3561", brand: "Apple", os: "iOS" },
  { prefix: "3589", brand: "Apple", os: "iOS" },
  { prefix: "3594", brand: "Apple", os: "iOS" },
  { prefix: "3526", brand: "Samsung", os: "Android" },
  { prefix: "3551", brand: "Samsung", os: "Android" },
  { prefix: "3584", brand: "Samsung", os: "Android" },
  { prefix: "86", brand: "Xiaomi / Honor / Vivo", os: "Android" },
  { prefix: "35", brand: "GSM / Smartphone", os: "Other" },
];

/**
 * Decodes device brand and model from an 8-digit TAC (or 15-digit IMEI).
 */
export function decodeTac(imeiOrTac: string): TacDeviceInfo {
  const clean = imeiOrTac.replace(/\D/g, "");
  const tac = clean.slice(0, 8);

  const exact = TAC_DATABASE[tac];
  if (exact) {
    return {
      tac,
      ...exact,
      recognized: true,
    };
  }

  const hint = PREFIX_BRAND_HINTS.find((item) => tac.startsWith(item.prefix));
  if (hint) {
    return {
      tac,
      brand: hint.brand,
      model: "Aniqlanmagan model (TAC bazada yo'q)",
      os: hint.os,
      recognized: false,
    };
  }

  return {
    tac,
    brand: "Noma'lum ishlab chiqaruvchi",
    model: "Aniqlanmagan model",
    os: "Other",
    recognized: false,
  };
}

/** "Apple iPhone 15 Pro" for a known TAC, "" otherwise (prefix guesses are not shown to users). */
export function deviceName(device: TacDeviceInfo): string {
  if (!device.recognized) return "";
  return device.model.startsWith(device.brand) ? device.model : `${device.brand} ${device.model}`;
}

export function listSupportedTacSamples(): TacDeviceInfo[] {
  return Object.entries(TAC_DATABASE).map(([tac, info]) => ({
    tac,
    ...info,
    recognized: true,
  }));
}
