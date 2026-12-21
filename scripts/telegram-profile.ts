/**
 * Sets what people see on the bot's own page: its command list and descriptions.
 * Run once after changing them: TELEGRAM_BOT_TOKEN=... npx tsx scripts/telegram-profile.ts
 */
import { Api } from "grammy";

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
const api = new Api(token);

async function main(): Promise<void> {
  await api.setMyCommands([
    { command: "menu", description: "Menyu" },
    { command: "tekshirish", description: "Telefonni IMEI bo'yicha tekshirish" },
    { command: "yoqotdim", description: "Telefonim yo'qoldi yoki o'g'irlandi" },
    { command: "hamyon", description: "Hamyon va to'lovlar" },
  ]);
  // Shown in the empty chat, before Start is pressed.
  await api.setMyDescription(
    "Telefon sotib olishdan oldin IMEI raqamini yoki quti shtrix-kodining rasmini yuboring: nasiyadami, o'g'irlanganmi yoki yo'qolganmi, bilib olasiz.\n\nПроверка телефона по IMEI: рассрочка, кража, потеря.",
  );
  // Shown on the profile page and next to a shared link.
  await api.setMyShortDescription("Telefonni IMEI bo'yicha tekshirish: nasiya, o'g'irlik, yo'qolish. Проверка IMEI.");
  console.log("Bot profile updated");
}

void main();
