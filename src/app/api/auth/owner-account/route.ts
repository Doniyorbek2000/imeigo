import { NextRequest, NextResponse } from "next/server";
import { deleteOwnerAccount, getOwnerAccount, normalizeEmail, setOwnerEmail } from "@/lib/owner";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { requireSession } from "../../my-phones/session";

/** The signed-in owner's phone and optional email login. */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const account = await getOwnerAccount(session.userId);
  if (!account) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ account });
}

/** Adds, changes or (with an empty string) removes the owner's email login. */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "owner-email", 10, 60 * 60 * 1000);
  if (limited) return limited;
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const raw = typeof body?.email === "string" ? body.email.trim() : "";
  const email = raw ? normalizeEmail(raw) : null;
  if (raw && !email) return NextResponse.json({ error: "INVALID_EMAIL" }, { status: 400 });

  const result = await setOwnerEmail(session.userId, email);
  if (result === "EMAIL_EXISTS") return NextResponse.json({ error: "EMAIL_EXISTS" }, { status: 409 });
  if (result === "NOT_OWNER") return NextResponse.json({ error: "GENERIC" }, { status: 400 });
  return NextResponse.json({ account: { email } });
}

/** Permanently deletes the signed-in owner's or store's account after the password is re-entered, then signs out. */
export async function DELETE(request: NextRequest) {
  const limited = rateLimit(request, "owner-delete", 5, 60 * 60 * 1000);
  if (limited) return limited;
  const session = await requireSession();
  if (session instanceof NextResponse) return session;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password || password.length > 200) return NextResponse.json({ error: "WRONG_PASSWORD" }, { status: 403 });

  const result = await deleteOwnerAccount(session.userId, password);
  if (result === "WRONG_PASSWORD") return NextResponse.json({ error: "WRONG_PASSWORD" }, { status: 403 });
  if (result === "NOT_ALLOWED") return NextResponse.json({ error: "GENERIC" }, { status: 400 });
  const response = NextResponse.json({ deleted: true });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
