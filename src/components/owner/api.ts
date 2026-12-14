import type { Dictionary } from "@/lib/i18n";

export type OwnerErrorKey = keyof Dictionary["myPhones"]["errors"];

/** POST/PATCH/DELETE helper for the owner API: null on success, else an error key the UI can translate. */
export async function ownerRequest(url: string, method: "POST" | "DELETE" | "PATCH", body?: unknown): Promise<OwnerErrorKey | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) return null;
    if (res.status === 401) return "INVALID_LOGIN";
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 429) return data.error === "CODE_COOLDOWN" || data.error === "CODE_LIMIT" ? data.error : "RATE_LIMITED";
    return (data.error as OwnerErrorKey | undefined) ?? "GENERIC";
  } catch {
    return "GENERIC";
  }
}
