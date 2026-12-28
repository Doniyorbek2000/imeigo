import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { ConnectError, connectAccount, isOwnState } from "@/lib/instagram";
import { callbackUrl, customersUrl } from "@/lib/instagram-urls";

const KEEP_MS = 60_000;
// Some browsers ask for this address twice, and Meta takes a code once: the repeat gets the first one's answer.
// shortcut: lives in process memory (one pm2 instance); move it to the DB if MDM ever runs clustered.
const results = new Map<string, Promise<string>>();

function connectOnce(storeId: string, code: string, redirectUri: string): Promise<string> {
  const key = `${storeId}:${code}`;
  const known = results.get(key);
  if (known) return known;
  const result = connectAccount(storeId, code, redirectUri).then(
    () => "ok",
    (err: unknown) => {
      console.error("[instagram callback]", err instanceof Error ? err.message : err);
      return err instanceof ConnectError ? err.reason : "error";
    }
  );
  results.set(key, result);
  setTimeout(() => results.delete(key), KEEP_MS).unref();
  return result;
}

/** Instagram returns here with ?code or ?error. */
export async function GET(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return NextResponse.redirect(customersUrl(req, "error"));
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return NextResponse.redirect(customersUrl(req, "denied"));
  const code = q.get("code") ?? "";
  if (!code || !(await isOwnState(q.get("state") ?? "", access))) return NextResponse.redirect(customersUrl(req, "error"));
  return NextResponse.redirect(customersUrl(req, await connectOnce(access.storeId, code, callbackUrl(req))));
}
