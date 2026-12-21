import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { webhookCallback } from "grammy";
import { getTelegramBot } from "@/lib/telegram-bot";

export async function GET() {
  const configured = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
  return NextResponse.json({
    ok: true,
    botConfigured: configured,
    endpoint: "/api/telegram",
    commands: ["/menu", "/tekshirish", "/yoqotdim", "/hamyon", "<15-digit IMEI>", "<barcode photo>"],
  });
}

export async function POST(request: NextRequest) {
  const bot = getTelegramBot();
  if (!bot) {
    return NextResponse.json(
      {
        error: "TELEGRAM_BOT_TOKEN_MISSING",
        message: "Set TELEGRAM_BOT_TOKEN in .env to handle Telegram webhooks.",
      },
      { status: 503 }
    );
  }

  // Admin wallet top-ups run through this bot: without the secret anyone could forge an admin's update.
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secret && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "TELEGRAM_WEBHOOK_SECRET_MISSING" }, { status: 503 });
  }
  if (secret) {
    const given = Buffer.from(request.headers.get("x-telegram-bot-api-secret-token") ?? "");
    const expected = Buffer.from(secret);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
    }
  }

  // Always 200: a timeout or a thrown handler would make Telegram redeliver the update, repeating actions like a payment.
  const handleUpdate = webhookCallback(bot, "std/http", { onTimeout: "return", timeoutMilliseconds: 25_000 });
  try {
    return await handleUpdate(request);
  } catch (err) {
    console.error("[telegram-webhook]", err);
    return NextResponse.json({ ok: true });
  }
}
