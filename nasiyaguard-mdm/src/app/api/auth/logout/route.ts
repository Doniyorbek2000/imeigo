import { NextRequest, NextResponse } from "next/server";
import { MDM_SESSION_COOKIE } from "@/lib/auth";

export async function POST(_req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(MDM_SESSION_COOKIE);
  return res;
}
